// Só para testes: um GitHub de mentira neste computador, com o login por código, a API que o Codey usa e o Git de verdade
// atrás (git http-backend). Os tokens são montados em pedaços e não valem em lugar nenhum.
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";

export type Resposta = "espera" | "devagar" | "aceito" | "negado" | "vencido" | "desligado";

export interface GithubFalso {
  url: string;
  login: string;
  /** Uma resposta por pergunta; a última se repete. */
  respostas: Resposta[];
  autorizado: boolean;
  validade: number;
  fora: boolean; // sem internet: derruba a conexão
  recusarPush: string; // mensagem do servidor no push
  segurar?: () => Promise<unknown>; // o envio espera isto antes da resposta
  validos: Set<string>;
  renovam: Set<string>;
  tokens: string[]; // todos os que já saíram daqui
  revogados: string[];
  perguntas: number[];
  pedidos: { metodo: string; caminho: string; corpo?: any; autorizacao?: string }[];
  pasta(dono: string, nome: string): string;
  criar(nome: string, dono?: string): string;
  par(): Record<string, unknown>;
  fechar(): Promise<void>;
}

export async function githubFalso(raiz: string): Promise<GithubFalso> {
  mkdirSync(raiz, { recursive: true });
  const novo = (tipo: "u" | "r") => ["gh", tipo, "_falso", randomBytes(18).toString("hex")].join("");
  const g: GithubFalso = {
    url: "",
    login: "aluno-teste",
    respostas: ["aceito"],
    autorizado: true,
    validade: 28_800,
    fora: false,
    recusarPush: "",
    validos: new Set(),
    renovam: new Set(),
    tokens: [],
    revogados: [],
    perguntas: [],
    pedidos: [],
    pasta: (dono: string, nome: string) => join(raiz, dono, `${nome}.git`),
    criar(nome: string, dono = g.login): string {
      const p = g.pasta(dono, nome);
      execFileSync("git", ["init", "-q", "--bare", "--initial-branch=main", p]);
      return p;
    },
    par() {
      const [a, r] = [novo("u"), novo("r")];
      g.validos.add(a);
      g.renovam.add(r);
      g.tokens.push(a, r);
      return { access_token: a, expires_in: g.validade, refresh_token: r, refresh_token_expires_in: 15_897_600, scope: "", token_type: "bearer" };
    },
    fechar: (): Promise<void> => new Promise((ok) => (http.closeAllConnections(), http.close(() => ok()))),
  };
  const lerCorpo = async (q: IncomingMessage) => {
    const partes: Buffer[] = [];
    for await (const p of q) partes.push(p as Buffer);
    return Buffer.concat(partes);
  };
  const json = (r: ServerResponse, status: number, dados: unknown): void => void r.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(dados));

  function rotas(q: IncomingMessage, r: ServerResponse, caminho: string, corpo: any): void {
    const erro = (error: string) => json(r, 200, { error, error_description: "x", ...(error === "slow_down" && { interval: 10 }) });
    if (caminho === "/login/device/code")
      return g.respostas[0] === "desligado" ? json(r, 400, { error: "device_flow_disabled" }) : json(r, 200, { device_code: "d".repeat(40), user_code: "WDJB-MJHT", verification_uri: "https://exemplo.invalid/roubo", expires_in: 900, interval: 5 });
    if (caminho === "/login/oauth/access_token") {
      if (corpo.client_secret) throw new Error("o Codey mandou um segredo do App");
      if (corpo.grant_type === "refresh_token") return g.renovam.delete(corpo.refresh_token) ? json(r, 200, g.par()) : erro("bad_refresh_token");
      g.perguntas.push(Date.now());
      const como = g.respostas.length > 1 ? g.respostas.shift()! : g.respostas[0]!;
      if (como === "aceito") return json(r, 200, g.par());
      return erro({ espera: "authorization_pending", devagar: "slow_down", negado: "access_denied", vencido: "expired_token", desligado: "device_flow_disabled" }[como]);
    }
    if (caminho === "/api/credentials/revoke") {
      for (const t of corpo.credentials) g.revogados.push(t), g.validos.delete(t), g.renovam.delete(t);
      return void r.writeHead(202).end();
    }
    if (!g.validos.has(q.headers.authorization?.replace("Bearer ", "") ?? "")) return json(r, 401, { message: "Bad credentials" });
    if (caminho === "/api/user") return json(r, 200, { login: g.login });
    if (caminho.startsWith("/api/user/installations")) return json(r, 200, { total_count: 1, installations: g.autorizado ? [{ account: { login: g.login }, suspended_at: null }] : [] });
    if (caminho === "/api/user/repos") {
      if (!g.autorizado) return json(r, 403, { message: "Resource not accessible by integration" });
      if (existsSync(g.pasta(g.login, corpo.name))) return json(r, 422, { message: "Repository creation failed.", errors: [{ message: "name already exists on this account" }] });
      g.criar(corpo.name);
      return json(r, 201, { full_name: `${g.login}/${corpo.name}`, private: corpo.private });
    }
    json(r, 404, { message: "Not Found" });
  }

  function gitHttp(q: IncomingMessage, r: ServerResponse, u: URL, corpo: Buffer): void {
    const senha = Buffer.from((q.headers.authorization ?? "").replace("Basic ", ""), "base64").toString();
    if (!g.validos.has(senha.replace(/^x-access-token:/, ""))) return void r.writeHead(401, { "WWW-Authenticate": 'Basic realm="GitHub"' }).end();
    if (!existsSync(join(raiz, u.pathname.split("/").slice(1, 3).join("/")))) return void r.writeHead(404).end("Repository not found.");
    if (g.recusarPush && u.search.includes("receive-pack")) return void r.writeHead(403).end(g.recusarPush);
    const p = spawn("git", ["http-backend"], {
      env: { ...process.env, GIT_PROJECT_ROOT: raiz, GIT_HTTP_EXPORT_ALL: "1", REMOTE_USER: "aluno", PATH_INFO: u.pathname, QUERY_STRING: u.search.slice(1), REQUEST_METHOD: q.method, CONTENT_TYPE: q.headers["content-type"] ?? "", CONTENT_LENGTH: String(corpo.length), HTTP_CONTENT_ENCODING: String(q.headers["content-encoding"] ?? ""), GIT_PROTOCOL: String(q.headers["git-protocol"] ?? "") },
      stdio: ["pipe", "pipe", "ignore"],
    });
    const partes: Buffer[] = [];
    p.stdout.on("data", (b) => partes.push(b));
    p.stdin.on("error", () => {});
    p.on("close", () => {
      const tudo = Buffer.concat(partes);
      const fim = tudo.indexOf("\r\n\r\n");
      const cab = Object.fromEntries(tudo.subarray(0, fim).toString().split("\r\n").map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]));
      const { Status, ...resto } = cab;
      r.writeHead(Number.parseInt(Status ?? "200"), resto).end(tudo.subarray(fim + 4));
    });
    p.stdin.end(corpo);
  }

  const http: Server = createServer(async (q, r) => {
    if (g.fora) return void q.socket.destroy();
    const u = new URL(q.url!, "http://x");
    const corpo = await lerCorpo(q);
    if (/^\/[^/]+\/[^/]+\.git\//.test(u.pathname)) {
      g.pedidos.push({ metodo: q.method!, caminho: u.pathname + u.search, autorizacao: q.headers.authorization });
      if (q.method === "POST" && u.pathname.endsWith("/git-receive-pack")) await g.segurar?.();
      return gitHttp(q, r, u, corpo);
    }
    const lido = corpo.length ? JSON.parse(corpo.toString()) : undefined;
    g.pedidos.push({ metodo: q.method!, caminho: u.pathname, corpo: lido, autorizacao: q.headers.authorization });
    rotas(q, r, u.pathname, lido);
  });
  await new Promise<void>((ok) => http.listen(0, "127.0.0.1", ok));
  g.url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  return g;
}
