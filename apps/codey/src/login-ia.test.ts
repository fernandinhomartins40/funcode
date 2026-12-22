// Programas falsos que falam o mesmo protocolo do `claude auth login` e do `codex app-server`. Nenhuma conta é usada.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { criarLoginIa, type DepsLoginIa } from "./login-ia.js";
import { vivo } from "./processos.js";
import type { Perfil } from "./config.js";

const DIR = mkdtempSync(join(tmpdir(), "login-"));
const CLAUDE = join(DIR, "claude.mjs");
writeFileSync(
  CLAUDE,
  `import { writeFileSync } from "node:fs";
writeFileSync(process.env.PID_EM, String(process.pid));
const modo = process.env.MODO;
if (modo !== "mudo") process.stdout.write("Opening browser to sign in...\\nIf the browser didn't open, visit: https://claude.com/cai/oauth?x=1\\n\\nPaste code here if prompted > ");
if (modo === "sai") process.exit(1);
process.stdin.once("data", (d) => {
  if (String(d).trim() === "codigo-bom#1") process.exit(0);
  process.stderr.write("OAuth error: That code wasn't accepted.\\n");
  process.exit(1);
});
setInterval(() => {}, 1000);
`,
);
const CODEX = join(DIR, "codex.mjs");
writeFileSync(
  CODEX,
  `import { createInterface } from "node:readline";
import { writeFileSync } from "node:fs";
if (process.argv[2] !== "app-server" || !process.argv.includes("cli_auth_credentials_store=file")) process.exit(2);
writeFileSync(process.env.PID_EM, String(process.pid));
const diz = (m) => process.stdout.write(JSON.stringify(m) + "\\n");
createInterface({ input: process.stdin }).on("line", (l) => {
  const m = JSON.parse(l);
  if (m.method === "initialize") diz({ id: m.id, result: {} });
  if (m.method === "account/login/start" && m.params.type === "chatgpt") {
    diz({ id: m.id, result: { authUrl: "https://auth.openai.com/oauth?y=2" } });
    if (process.env.MODO !== "espera") setTimeout(() => diz({ method: "account/login/completed", params: { success: process.env.MODO !== "recusa" } }), 100);
  }
});
`,
);

let n = 0;
function montar(provedor: "claude" | "codex", modo: string, d: DepsLoginIa = {}) {
  const abertos: string[] = [];
  const login = criarLoginIa({ abrirNavegador: (u) => abertos.push(u), ...d });
  const perfil: Perfil = { id: `c${++n}`, nome: "Conta", pasta: DIR, provedor };
  const pidEm = join(DIR, `pid${n}`);
  let terminou = 0;
  login.iniciar(
    perfil,
    { exe: provedor === "codex" ? CODEX : CLAUDE, args: provedor === "codex" ? ["login", "-c", "cli_auth_credentials_store=file"] : ["auth", "login"], env: { ...(process.env as Record<string, string>), MODO: modo, PID_EM: pidEm } },
    () => terminou++,
  );
  return { login, perfil, abertos, pid: () => Number(readFileSync(pidEm, "utf8")), pidEm, terminou: () => terminou };
}

async function ate(ok: () => boolean, oQue: string): Promise<void> {
  for (let i = 0; i < 600 && !ok(); i++) await new Promise((r) => setTimeout(r, 100));
  assert.ok(ok(), oQue);
}

test("Claude: mostra o link, aceita o código colado e termina; o código não vai para lugar nenhum além do programa", async () => {
  const t = montar("claude", "ok", { identidade: async () => ({ plano: "pro" }) });
  await ate(() => t.login.atual()?.status === "esperando", "sem link");
  assert.deepEqual([t.login.atual()!.url, t.login.atual()!.pedeCodigo, t.abertos], ["https://claude.com/cai/oauth?x=1", true, []]); // o CLI abre o navegador sozinho
  assert.equal(t.login.enviarCodigo("a b; rm"), false);
  assert.equal(t.login.enviarCodigo("codigo-bom#1\n"), true);
  await ate(() => t.login.atual()?.status === "feito", "não terminou");
  assert.deepEqual(t.login.atual(), { perfil: t.perfil.id, provedor: "claude", status: "feito" }); // sem link nem código guardados
  assert.equal(t.terminou(), 1);
});

test("Claude: código recusado e programa que desiste explicam o que fazer", async () => {
  const t = montar("claude", "ok");
  await ate(() => t.login.atual()?.status === "esperando", "sem link");
  t.login.enviarCodigo("codigo-ruim");
  await ate(() => t.login.atual()?.status === "erro", "sem erro");
  assert.match(t.login.atual()!.erro!, /código não foi aceito/);
  const s = montar("claude", "sai");
  await ate(() => s.login.atual()?.status === "erro", "sem erro");
  assert.match(s.login.atual()!.erro!, /não terminou.*assinatura/);
});

test("ChatGPT: abre o navegador no link que o programa devolve e avisa conta sem assinatura", async () => {
  const t = montar("codex", "ok", { identidade: async () => ({ plano: "free" }) });
  await ate(() => t.login.atual()?.status === "feito", "não terminou");
  assert.deepEqual(t.abertos, ["https://auth.openai.com/oauth?y=2"]);
  assert.match(t.login.atual()!.aviso!, /sem assinatura paga/);
  await ate(() => !vivo(t.pid()), "o programa ficou aberto");
  const r = montar("codex", "recusa");
  await ate(() => r.login.atual()?.status === "erro", "sem erro");
  assert.match(r.login.atual()!.erro!, /assinatura/);
});

test("cancelar e tempo esgotado fecham o programa", async () => {
  const t = montar("codex", "espera");
  await ate(() => t.login.atual()?.status === "esperando", "sem link");
  assert.equal(t.login.cancelar("outra-conta"), false);
  assert.equal(t.login.cancelar(t.perfil.id), true);
  assert.equal(t.login.atual(), undefined);
  assert.equal(t.terminou(), 1);
  await ate(() => !vivo(t.pid()), "o programa ficou aberto");
  const s = montar("claude", "ok", { prazoMs: 15_000 });
  await ate(() => existsSync(s.pidEm), "não abriu");
  await ate(() => s.login.atual()?.status === "erro", "sem prazo");
  assert.match(s.login.atual()!.erro!, /demorou demais/);
  await ate(() => !vivo(s.pid()), "o programa ficou aberto");
});

test("programa que não existe: diz para reinstalar", async () => {
  const login = criarLoginIa();
  login.iniciar({ id: "x", nome: "X", pasta: DIR, provedor: "claude" }, { exe: join(DIR, "nao-existe.exe"), args: [], env: {} }, () => {});
  await ate(() => login.atual()?.status === "erro", "sem erro");
  assert.match(login.atual()!.erro!, /Reinstale o Codey/);
});
