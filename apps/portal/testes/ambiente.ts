// Sobe um Postgres descartável, aplica a migração em banco novo e inicia o portal já construído.
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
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

export async function subirAmbiente() {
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

  const parar = async () => {
    servidor.kill();
    await pg.stop();
    rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  };
  for (let i = 0; i < 120; i++) {
    if (await fetch(`${url}/api/health`).then((r) => r.ok, () => false)) {
      return { url, env, admin, parar, registro: () => saida };
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  await parar();
  throw new Error(`O portal não subiu:\n${saida}`);
}
