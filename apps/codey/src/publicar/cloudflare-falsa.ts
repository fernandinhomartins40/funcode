// Só para testes: uma Cloudflare de mentira neste computador, com as rotas e os formatos da documentação oficial
// (https://developers.cloudflare.com/pages/get-started/direct-upload/), o login pelo site e os sites servidos como o Pages
// serve. Os passes são montados em pedaços e não valem em lugar nenhum.
import { blake3 } from "@noble/hashes/blake3.js";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { extname } from "node:path";

export const CONTA = "a".repeat(32);
export const OUTRA = "b".repeat(32);
const passeFalso = (tipo: string) => [tipo, "_", randomBytes(24).toString("hex")].join("");
const id = () => randomBytes(16).toString("hex");

interface Projeto {
  id: string;
  name: string;
  subdomain: string;
  production_branch: string;
  created_on: string;
  source?: object;
  implantacoes: { id: string; arquivos: Map<string, string>; vistas: number; estado: string }[];
}

export async function cloudflareFalsa() {
  const f = {
    url: "",
    token: passeFalso("cfut"),
    contas: [{ id: CONTA, name: "Conta da Ana" }] as { id: string; name: string }[],
    listaContas: true,
    situacao: "active" as "active" | "expired" | "disabled",
    permissao: true,
    /** Derruba a conexão em vez de responder. */
    fora: false,
    /** Falha uma rota: status e quantas vezes. Status 0 derruba a conexão; "depois" faz o trabalho e derruba. */
    falhar: [] as { rota: RegExp; status: number | "depois"; vezes: number }[],
    /** Quantas conferências até a publicação ficar pronta, e quantas visitas até o endereço responder. */
    demora: 0,
    demoraEndereco: 0,
    enderecoFora: false,
    /** O nome já é de outra pessoa no pages.dev: a Cloudflare dá um sufixo. */
    comSufixo: false,
    recusarNome: 0,
    atraso: 0,
    projetos: new Map<string, Projeto>(),
    guardados: new Map<string, { bytes: Buffer; tipo: string }>(),
    pedidos: [] as { metodo: string; caminho: string; autorizacao?: string; tamanho: number }[],
    /** Tudo que foi enviado, byte por byte, para procurar o que não podia sair. */
    recebido: [] as Buffer[],
    revogados: [] as string[],
    tokensDoSite: new Set<string>(),
    autorizar: "aceito" as "aceito" | "negado",
    criar(nome: string, op: Partial<Projeto> = {}, conta = CONTA): Projeto {
      const p: Projeto = { id: id(), name: nome, subdomain: `${nome}${f.comSufixo ? "-7xk" : ""}.pages.dev`, production_branch: "main", created_on: new Date().toISOString(), implantacoes: [], ...op };
      f.projetos.set(`${conta}/${nome}`, p);
      return p;
    },
    /** Os caminhos que o endereço mostra agora. */
    noAr: (nome: string, conta = CONTA) => [...(f.projetos.get(`${conta}/${nome}`)?.implantacoes.at(-1)?.arquivos.keys() ?? [])].sort(),
    fechar: async () => {
      http.closeAllConnections();
      await new Promise((r) => http.close(r));
    },
  };
  const jwts = new Map<string, string>();
  const codigos = new Map<string, { desafio: string; volta: string; cliente: string }>();

  const corpoDe = async (req: IncomingMessage) => {
    const p: Buffer[] = [];
    for await (const x of req) p.push(x as Buffer);
    return Buffer.concat(p);
  };
  const vista = (p: Projeto) => {
    const u = p.implantacoes.at(-1);
    const d = u && { id: u.id, latest_stage: { name: "deploy", status: u.estado } };
    return { id: p.id, name: p.name, subdomain: p.subdomain, domains: [p.subdomain], production_branch: p.production_branch, created_on: p.created_on, ...(p.source && { source: p.source }), canonical_deployment: d ?? null, latest_deployment: d ?? null };
  };

  /** Como o Pages serve: a pasta mostra o index.html, .html sai do endereço e, sem 404.html, o que falta mostra o começo. */
  function servir(p: Projeto | undefined, caminho: string, res: ServerResponse): void {
    const u = p?.implantacoes.filter((x) => x.estado === "success").at(-1);
    if (!u || f.enderecoFora || u.vistas++ < f.demoraEndereco) return void res.writeHead(522, { "Content-Type": "text/html" }).end("<h1>ainda não</h1>");
    let c = decodeURIComponent(caminho);
    if (/(^|\/)index\.html$/.test(c)) return void res.writeHead(308, { Location: c.replace(/index\.html$/, "") }).end();
    if (c.endsWith(".html")) return void res.writeHead(308, { Location: c.slice(0, -5) }).end();
    if (c.endsWith("/")) c += "index.html";
    const chave = u.arquivos.get(c) ?? u.arquivos.get(`${c}.html`) ?? u.arquivos.get("/404.html") ?? u.arquivos.get("/index.html");
    const a = chave && f.guardados.get(chave);
    if (!a) return void res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": a.tipo, "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=0, must-revalidate", ETag: `"${chave}"`, "Access-Control-Allow-Origin": "*", "Referrer-Policy": "strict-origin-when-cross-origin" }).end(a.bytes);
  }

  async function atender(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const u = new URL(req.url ?? "/", "http://x");
    const sitio = /^([a-z0-9-]+)\.localhost(:\d+)?$/.exec(req.headers.host ?? "")?.[1];
    const porNome = (sub: string) => [...f.projetos.values()].find((p) => p.subdomain === `${sub}.pages.dev`);
    if (sitio) return servir(porNome(sitio), u.pathname, res);
    const corpo = await corpoDe(req);
    f.pedidos.push({ metodo: req.method!, caminho: u.pathname, autorizacao: req.headers.authorization, tamanho: corpo.length });
    f.recebido.push(corpo);
    if (f.fora) return void req.socket.destroy();
    if (f.atraso) await new Promise((r) => setTimeout(r, f.atraso));
    const json = (status: number, dados: unknown) => {
      if (depois) return void req.socket.destroy();
      res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(dados));
    };
    const certo = (result: unknown) => json(200, { success: true, errors: [], messages: [], result });
    // O texto dos erros é um só, reconhecível: se aparecer em tela ou log, o teste acusa.
    const errado = (status: number, code = 10000) => json(status, { success: false, errors: [{ code, message: "TEXTO-CRU-DA-CLOUDFLARE" }], messages: [], result: null });
    let depois = false;
    const falha = f.falhar.find((x) => x.vezes > 0 && x.rota.test(`${req.method} ${u.pathname}`));
    if (falha) {
      falha.vezes--;
      if (falha.status === 0) return void req.socket.destroy();
      if (falha.status === "depois") depois = true;
      else return errado(falha.status);
    }
    const site = /^\/site\/([a-z0-9-]+)\.pages\.dev(\/.*)$/.exec(u.pathname);
    if (site) return servir(porNome(site[1]!), site[2]!, res);

    // ---------- Login pelo site ----------
    if (u.pathname === "/oauth2/auth") {
      const volta = new URL(u.searchParams.get("redirect_uri")!);
      volta.searchParams.set("state", u.searchParams.get("state")!);
      if (f.autorizar === "negado") volta.searchParams.set("error", "access_denied");
      else {
        const codigo = randomBytes(16).toString("hex");
        codigos.set(codigo, { desafio: u.searchParams.get("code_challenge")!, volta: u.searchParams.get("redirect_uri")!, cliente: u.searchParams.get("client_id")! });
        volta.searchParams.set("code", codigo);
      }
      return void res.writeHead(302, { Location: volta.href }).end();
    }
    if (u.pathname === "/oauth2/token" || u.pathname === "/oauth2/revoke") {
      const q = new URLSearchParams(corpo.toString());
      if (u.pathname.endsWith("revoke")) return f.revogados.push(q.get("token")!), f.tokensDoSite.delete(q.get("token")!), json(200, {});
      const c = codigos.get(q.get("code") ?? "");
      codigos.delete(q.get("code") ?? "");
      const provou = c && c.desafio === createHash("sha256").update(q.get("code_verifier") ?? "").digest("base64url") && c.volta === q.get("redirect_uri") && c.cliente === q.get("client_id");
      if (!provou && !f.tokensDoSite.has(q.get("refresh_token") ?? "")) return json(400, { error: "invalid_grant" });
      const [a, r] = [passeFalso("cfoat"), passeFalso("cfort")];
      f.tokensDoSite.add(a).add(r);
      return json(200, { access_token: a, refresh_token: r, expires_in: 3600, token_type: "bearer" });
    }

    // ---------- API ----------
    const passe = req.headers.authorization?.replace(/^Bearer /, "") ?? "";
    const c = u.pathname.replace("/client/v4", "");
    if (c.startsWith("/pages/assets/")) {
      if (!jwts.has(passe)) return errado(403);
      const dados = JSON.parse(corpo.toString());
      if (c.endsWith("/check-missing")) return certo(dados.hashes.filter((h: string) => !f.guardados.has(h)));
      if (c.endsWith("/upsert-hashes")) return certo(null);
      for (const x of dados) {
        const bytes = Buffer.from(x.value, "base64");
        if (!x.base64 || !/^[0-9a-f]{32}$/.test(x.key) || !x.metadata?.contentType) return errado(400);
        f.guardados.set(x.key, { bytes, tipo: x.metadata.contentType });
      }
      return certo(null);
    }
    const doSite = f.tokensDoSite.has(passe);
    if (passe !== f.token && !doSite) return errado(c === "/user/tokens/verify" ? 401 : 403, 1000);
    if (c === "/user/tokens/verify") return certo({ id: id(), status: f.situacao });
    if (f.situacao !== "active") return errado(403);
    if (c === "/accounts") return f.listaContas ? certo(f.contas) : errado(403);
    const m = /^\/accounts\/([0-9a-f]{32})\/pages\/projects(?:\/([^/]+)(?:\/(.+))?)?$/.exec(c);
    if (!m || !f.contas.some((x) => x.id === m[1]) || !f.permissao) return errado(403);
    const [, conta, nome, resto] = m as unknown as [string, string, string | undefined, string | undefined];
    if (!nome) {
      if (req.method === "GET") return certo([...f.projetos].filter(([k]) => k.startsWith(conta)).map(([, p]) => vista(p)));
      const dados = JSON.parse(corpo.toString());
      if (f.recusarNome || !/^[a-z0-9][a-z0-9-]*$/.test(dados.name) || f.projetos.has(`${conta}/${dados.name}`)) return errado(f.recusarNome || 409, 8000000);
      return certo(vista(f.criar(dados.name, { production_branch: dados.production_branch }, conta)));
    }
    const p = f.projetos.get(`${conta}/${nome}`);
    if (!p) return errado(404, 8000007);
    if (!resto && req.method === "GET") return certo(vista(p));
    if (!resto && req.method === "DELETE") return f.projetos.delete(`${conta}/${nome}`), certo(null);
    if (resto === "upload-token") {
      const jwt = ["eyJ", id(), ".", id(), ".", id()].join("");
      jwts.set(jwt, nome);
      return certo({ jwt });
    }
    if (resto === "deployments" && req.method === "POST") {
      const form = await new Response(new Uint8Array(corpo), { headers: { "Content-Type": req.headers["content-type"]! } }).formData();
      const manifesto = Object.entries(JSON.parse(String(form.get("manifest")))) as [string, string][];
      if (form.get("branch") !== p.production_branch || manifesto.some(([k, h]) => !k.startsWith("/") || !f.guardados.has(h))) return errado(400);
      // Confere a conta do conteúdo como a documentação manda: base64 mais a extensão.
      for (const [k, h] of manifesto) if (Buffer.from(blake3(Buffer.from(f.guardados.get(h)!.bytes.toString("base64") + extname(k).slice(1)))).toString("hex").slice(0, 32) !== h) return errado(400);
      const d = { id: id(), arquivos: new Map(manifesto), vistas: 0, estado: f.demora ? "active" : "success" };
      p.implantacoes.push(d);
      return certo({ id: d.id, url: `https://${d.id.slice(0, 8)}.${p.subdomain}`, environment: "production", latest_stage: { name: "queued", status: "active" } });
    }
    const dep = p.implantacoes.find((x) => resto === `deployments/${x.id}`);
    if (!dep) return errado(404);
    if (dep.estado === "active" && f.demora-- <= 0) dep.estado = "success";
    return certo({ id: dep.id, latest_stage: { name: "deploy", status: dep.estado } });
  }

  const http = createServer((req, res) => void atender(req, res).catch(() => res.writeHead(500).end()));
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  f.url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  return f;
}
export type CloudflareFalsa = Awaited<ReturnType<typeof cloudflareFalsa>>;
