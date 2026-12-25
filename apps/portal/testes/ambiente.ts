// Sobe um Postgres descartável, aplica a migração em banco novo e inicia o portal já construído.
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import EmbeddedPostgres from "embedded-postgres";

const require = createRequire(import.meta.url);
const portal = fileURLToPath(new URL("..", import.meta.url));
const db = path.join(portal, "../../packages/db");

export const portaLivre = () =>
  new Promise<number>((ok) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => ok(port));
    });
  });

export async function subirAmbiente(extra: Record<string, string> = {}) {
  const pasta = mkdtempSync(path.join(tmpdir(), "funcode-teste-"));
  const senha = randomBytes(12).toString("hex");
  const portaBanco = await portaLivre();
  const pg = new EmbeddedPostgres({
    databaseDir: path.join(pasta, "pg"),
    user: "funcode",
    password: senha,
    port: portaBanco,
    persistent: false,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => {},
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("funcode");

  const porta = await portaLivre();
  const url = `http://127.0.0.1:${porta}`;
  const env = {
    ...process.env,
    NODE_ENV: "production" as const,
    DATABASE_URL: `postgresql://funcode:${senha}@127.0.0.1:${portaBanco}/funcode`,
    AUTH_SECRET: randomBytes(32).toString("base64"),
    PUBLIC_APP_URL: url,
    SMTP_HOST: "",
    FUSE_ADMIN_KEY: "",
    CADASTRO_ABERTO: "sim",
    // Nunca herdar do PC de quem roda: cobrança só no modo que o teste pedir.
    PAGAMENTO: "",
    PAGAMENTO_LIBERADO: "",
    ASAAS_API_KEY: "",
    ASAAS_WEBHOOK_TOKEN: "",
    PONTE_URL: "",
    PASSE_CHAVE_PRIVADA: "",
    NODE_OPTIONS: `--import=${new URL("sem-rede.mjs", import.meta.url).href}`,
    ...extra,
  };
  const rodar = (script: string, args: string[], extra: Record<string, string> = {}) =>
    execFileSync(process.execPath, [script, ...args], { cwd: db, env: { ...env, ...extra }, encoding: "utf8" });
  rodar(require.resolve("prisma/build/index.js"), ["migrate", "deploy"]);
  const admin = { email: "admin@exemplo.test", senha: randomBytes(12).toString("hex") };
  rodar(path.join(db, "node_modules/tsx/dist/cli.mjs"), ["prisma/criar-admin.ts"], { ADMIN_EMAIL: admin.email, ADMIN_PASSWORD: admin.senha });

  // O `next` é chamado direto pelo Node, para encerrar o processo certo no fim.
  const servidor = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(porta)], {
    cwd: portal,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let saida = "";
  servidor.stdout.on("data", (d) => (saida += d));
  servidor.stderr.on("data", (d) => (saida += d));

  let bancoNoAr = true;
  const pararBanco = async () => {
    if (bancoNoAr) await pg.stop();
    bancoNoAr = false;
  };
  const parar = async () => {
    servidor.kill();
    await pararBanco();
    rmSync(pasta, { recursive: true, force: true, maxRetries: 15, retryDelay: 500 }); // com o PC cheio, o Windows demora a soltar os arquivos do banco
  };
  for (let i = 0; i < 120; i++) {
    if (await fetch(`${url}/api/health`).then((r) => r.ok, () => false)) {
      return { url, env, admin, parar, pararBanco, registro: () => saida };
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  await parar();
  throw new Error(`O portal não subiu:\n${saida}`);
}

/** A ponte de verdade, no mesmo banco e com o mesmo usuário restrito que a instalação cria na VPS. */
export async function subirPonte(amb: Awaited<ReturnType<typeof subirAmbiente>>, banco: { $executeRawUnsafe(sql: string): Promise<unknown> }, porta: number) {
  execFileSync(process.execPath, [require.resolve("prisma/build/index.js"), "db", "execute", "--file", "../../infra/vps/ponte-banco.sql", "--schema", "prisma/schema.prisma"], { cwd: db, env: amb.env });
  await banco.$executeRawUnsafe("ALTER ROLE funcode_ponte PASSWORD 'da-ponte'");
  const url = new URL(amb.env.DATABASE_URL);
  url.username = "funcode_ponte";
  url.password = "da-ponte";
  const processo = spawn(process.execPath, [path.join(portal, "../ponte/src/servidor.ts")], { env: { ...amb.env, DATABASE_URL: url.href, PORTAL_ORIGEM: amb.url, PORT: String(porta) }, stdio: ["ignore", "pipe", "pipe"] });
  let saida = "";
  processo.stdout.on("data", (d) => (saida += d));
  processo.stderr.on("data", (d) => (saida += d));
  for (let i = 0; i < 100 && !(await fetch(`http://127.0.0.1:${porta}/saude`).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 200));
  return { processo, registro: () => saida };
}

/** Um navegador mínimo: guarda cookies e não segue redirecionamento. */
export function navegadorDe(base: string, ip = "10.0.0.1") {
  const cookies = new Map<string, string>();
  async function pedir(caminho: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("x-real-ip", ip);
    if (cookies.size) headers.set("cookie", [...cookies].map(([k, v]) => `${k}=${v}`).join("; "));
    const r = await fetch(base + caminho, { ...init, headers, redirect: "manual" });
    for (const c of r.headers.getSetCookie()) {
      const [par = ""] = c.split(";");
      const i = par.indexOf("=");
      const [nome, valor] = [par.slice(0, i), par.slice(i + 1)];
      if (valor) cookies.set(nome, valor);
      else cookies.delete(nome);
    }
    return r;
  }
  async function auth(acao: string, campos: Record<string, string>) {
    const { csrfToken } = await (await pedir("/api/auth/csrf")).json();
    return pedir(`/api/auth/${acao}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Auth-Return-Redirect": "1" },
      body: new URLSearchParams({ csrfToken, ...campos }),
    });
  }
  return {
    cookies,
    pedir,
    entrar: async (email: string, senha: string) => {
      await auth("callback/credentials", { email, senha });
      return [...cookies.keys()].some((c) => c.endsWith("session-token"));
    },
    sair: () => auth("signout", {}),
    json: (caminho: string, corpo: unknown) =>
      pedir(caminho, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) }),
    /** Onde a página vai parar: "200", "404" ou o destino do redirecionamento. */
    async vai(caminho: string) {
      const r = await pedir(caminho);
      // Sem tirar o domínio: desvio com endereço absoluto quebraria atrás do nginx.
      return r.headers.get("location") ?? String(r.status);
    },
  };
}

const solto = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/**
 * Os formulários que a página manda ao navegador, com os campos escondidos (inclusive os que o Next usa
 * para saber qual ação do servidor chamar). `enviar` faz o que o navegador faria sem JavaScript.
 */
export async function formularios(n: ReturnType<typeof navegadorDe>, caminho: string) {
  const html = await (await n.pedir(caminho)).text();
  return [...html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/g)].map((m) => {
    const campos: [string, string][] = [];
    for (const [tag] of m[1]!.matchAll(/<input\b[^>]*>/g)) {
      const nome = /\sname="([^"]*)"/.exec(tag)?.[1];
      if (nome && /\stype="hidden"/.test(tag)) campos.push([solto(nome), solto(/\svalue="([^"]*)"/.exec(tag)?.[1] ?? "")]);
    }
    const tem = (nome: string, valor?: string) => campos.some(([k, v]) => k === nome && (valor === undefined || v === valor));
    const enviar = (quem: ReturnType<typeof navegadorDe>, mais: Record<string, string> = {}) => {
      const corpo = new FormData();
      for (const [k, v] of campos) corpo.append(k, v);
      for (const [k, v] of Object.entries(mais)) corpo.set(k, v);
      return quem.pedir(caminho, { method: "POST", body: corpo });
    };
    return { campos, tem, enviar, html: m[1]! };
  });
}

/** As ações do servidor que o Next publicou: identificador, nome e as telas que as atendem (rota de API não atende ação). */
export function acoesPublicadas() {
  const { node } = JSON.parse(readFileSync(path.join(portal, ".next/server/server-reference-manifest.json"), "utf8")) as {
    node: Record<string, { exportedName: string; workers: Record<string, unknown> }>;
  };
  const endereco = (t: string) => `/${t.replace(/^app\//, "").replace(/\/?page$/, "").split("/").filter((p) => p && !/^\(.*\)$/.test(p)).join("/")}`;
  return Object.entries(node).map(([id, a]) => ({ id, nome: a.exportedName, telas: Object.keys(a.workers).filter((t) => t.endsWith("page")).map(endereco) }));
}

/** Chama uma ação como o JavaScript da tela chamaria. Com `campos`, manda `(null, formulário)`; sem, nenhum argumento. */
export function chamarAcao(n: ReturnType<typeof navegadorDe>, caminho: string, id: string, campos?: Record<string, string>) {
  const headers: Record<string, string> = { "Next-Action": id, Accept: "text/x-component" };
  if (!campos) return n.pedir(caminho, { method: "POST", headers: { ...headers, "Content-Type": "text/plain;charset=UTF-8" }, body: "[]" });
  const corpo = new FormData();
  for (const [k, v] of Object.entries(campos)) corpo.append(`_1_${k}`, v);
  corpo.append("0", '[null,"$K1"]');
  return n.pedir(caminho, { method: "POST", headers, body: corpo });
}
