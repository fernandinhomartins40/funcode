// Um Postgres descartável com as migrações de verdade, o usuário restrito da ponte e clientes de WebSocket de verdade.
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import { WebSocket } from "ws";

export const PORTAL = "https://portal.exemplo.test";
const raiz = path.join(import.meta.dirname, "../../..");
export const resumo = (s: string) => createHash("sha256").update(s).digest("hex");

export const portaLivre = () =>
  new Promise<number>((ok) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => ok(port));
    });
  });

export async function subirBanco() {
  const pasta = mkdtempSync(path.join(tmpdir(), "funcode-ponte-"));
  const senha = randomBytes(12).toString("hex");
  const porta = await portaLivre();
  const servidor = new EmbeddedPostgres({ databaseDir: path.join(pasta, "pg"), user: "funcode", password: senha, port: porta, persistent: false, initdbFlags: ["--encoding=UTF8", "--locale=C"], onLog: () => {} });
  await servidor.initialise();
  await servidor.start();
  await servidor.createDatabase("funcode");
  const dono = new pg.Client({ connectionString: `postgresql://funcode:${senha}@127.0.0.1:${porta}/funcode` });
  await dono.connect();
  const migracoes = path.join(raiz, "packages/db/prisma/migrations");
  for (const m of readdirSync(migracoes).filter((d) => /^\d/.test(d)).sort()) await dono.query(readFileSync(path.join(migracoes, m, "migration.sql"), "utf8"));
  const permissoes = readFileSync(path.join(raiz, "infra/vps/ponte-banco.sql"), "utf8");
  await dono.query(permissoes);
  // Rodar de novo tem de ser seguro: é o que a instalação faz quando algo muda.
  await dono.query(permissoes);
  await dono.query(`ALTER ROLE funcode_ponte PASSWORD '${senha}'`);
  await dono.query(`INSERT INTO "missoes" ("id", "versao", "semana", "ordem", "conteudo") VALUES ('s01-m1', 2, 1, 1, '{"modelo":"pagina","passos":[{},{},{}]}')`);

  let serie = 0;
  return {
    url: `postgresql://funcode_ponte:${senha}@127.0.0.1:${porta}/funcode`,
    sql: async (texto: string, valores: unknown[] = []) => (await dono.query(texto, valores)).rows,
    async aluno(nome = "Aluno") {
      const id = `aluno${String(++serie).padStart(8, "0")}`;
      await dono.query(`INSERT INTO "users" ("id", "nome", "email", "senhaHash", "atualizadoEm") VALUES ($1, $2, $3, 'x', now())`, [id, nome, `${id}@exemplo.test`]);
      return id;
    },
    async aparelho(userId: string, nome = "PC") {
      const id = `aparelho${String(++serie).padStart(8, "0")}`;
      const chave = `fcd_${randomBytes(32).toString("base64url")}`;
      await dono.query(`INSERT INTO "dispositivos" ("id", "userId", "nomePc", "chaveHash") VALUES ($1, $2, $3, $4)`, [id, userId, nome, resumo(chave)]);
      return { id, chave };
    },
    async sessao(userId: string, segundos = 3600) {
      const id = `sessao${String(++serie).padStart(8, "0")}`;
      await dono.query(`INSERT INTO "sessions" ("id", "userId", "expiraEm") VALUES ($1, $2, (now() AT TIME ZONE 'UTC') + $3 * interval '1 second')`, [id, userId, segundos]);
      return id;
    },
    async bilhete(sessaoId: string, segundos = 30) {
      const token = randomBytes(32).toString("base64url");
      await dono.query(`INSERT INTO "ponte_bilhetes" ("tokenHash", "sessaoId", "expiraEm") VALUES ($1, $2, (now() AT TIME ZONE 'UTC') + $3 * interval '1 second')`, [resumo(token), sessaoId, segundos]);
      return token;
    },
    parar: async () => {
      await dono.end();
      await servidor.stop();
      rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
    },
  };
}
export type BancoDeTeste = Awaited<ReturnType<typeof subirBanco>>;

/** Guarda tudo que chega e deixa esperar por algo. */
export function acompanhar(ws: WebSocket) {
  const chegou: any[] = [];
  let fim: number | undefined;
  let recusa: number | undefined;
  ws.on("message", (d) => chegou.push(JSON.parse(String(d))));
  ws.on("close", (c) => (fim ??= c));
  ws.on("error", () => {});
  ws.on("unexpected-response", (req, r) => {
    recusa = r.statusCode;
    req.destroy();
  });
  const ate = async <T>(teste: () => T | undefined | false, oque = "algo", ms = 8000): Promise<T> => {
    const limite = Date.now() + ms;
    for (;;) {
      const r = teste();
      if (r !== undefined && r !== false) return r as T;
      if (Date.now() > limite) throw new Error(`Não aconteceu: ${oque}. Chegou: ${JSON.stringify(chegou).slice(0, 600)}; fim ${fim}, recusa ${recusa}`);
      await esperar(10);
    }
  };
  return {
    ws,
    chegou,
    ate,
    fim: () => ate(() => fim, "fechar"),
    aberto: () => ws.readyState === WebSocket.OPEN,
    /** "aberta" ou o código HTTP da recusa. */
    entrada: () => ate<number | "aberta">(() => (ws.readyState === WebSocket.OPEN ? "aberta" : recusa), "entrar ou ser recusado"),
    mensagem: (teste: (m: any) => boolean, oque = "mensagem") => ate(() => chegou.find(teste), oque),
    mandar: (m: unknown) => ws.send(typeof m === "string" ? m : JSON.stringify(m)),
  };
}
export type Cliente = ReturnType<typeof acompanhar>;

export const ligarCodey = (porta: number, chave: string, cabecalhos: Record<string, string> = {}) =>
  acompanhar(new WebSocket(`ws://127.0.0.1:${porta}/codey`, { headers: { Authorization: `Bearer ${chave}`, ...cabecalhos } }));
export const abrirTela = (porta: number, bilhete: string, origem = PORTAL, cabecalhos: Record<string, string> = {}) =>
  acompanhar(new WebSocket(`ws://127.0.0.1:${porta}/tela`, ["funcode.v1", `bilhete.${bilhete}`], { origin: origem, headers: cabecalhos }));

/** Espera a rede se acalmar para provar que algo NÃO chegou. */
export const calma = () => esperar(300);
