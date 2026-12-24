// Só para testes: faz o papel do `codex app-server`, com o mesmo protocolo (JSON-RPC por linha). O que ele responde está em
// ia-falsa.mjs. Como o de verdade na política do Codey, pede licença antes de cada comando e de cada mudança de arquivo.
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { atender } from "./ia-falsa.mjs";

const mandar = (m, depois) => process.stdout.write(`${JSON.stringify(m)}\n`, depois);
const threadId = "22222222-2222-4222-8222-222222222222";
const turnId = "turno-1";
const esperando = new Map();
let n = 0;
const nota = (method, params) => mandar({ method, params: { threadId, turnId, ...params } });
const pedir = (method, params) => new Promise((ok) => (esperando.set(`p${++n}`, ok), mandar({ id: `p${n}`, method, params: { threadId, turnId, ...params } })));
async function licenca(tipo, item, extra = {}) {
  nota("item/started", { item: { ...item, status: "inProgress" } });
  const { decision } = await pedir(`item/${tipo}/requestApproval`, { itemId: item.id, ...extra });
  if (!/^accept/.test(decision)) {
    nota("item/completed", { item: { ...item, status: "declined" } });
    throw new Error("negado");
  }
}
const mao = {
  async escrever(arquivo, texto) {
    const item = { type: "fileChange", id: `a${++n}`, changes: [{ path: resolve(arquivo), kind: { type: existsSync(arquivo) ? "update" : "add" }, diff: "" }] };
    await licenca("fileChange", item);
    writeFileSync(arquivo, texto);
    nota("item/completed", { item: { ...item, status: "completed" } });
  },
  async git(...a) {
    const item = { type: "commandExecution", id: `c${++n}`, command: `git ${a.map((x) => (/\s/.test(x) ? JSON.stringify(x) : x)).join(" ")}`, cwd: process.cwd() };
    await licenca("commandExecution", item, { command: item.command, cwd: item.cwd });
    const saida = execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    nota("item/completed", { item: { ...item, status: "completed", exitCode: 0, aggregatedOutput: saida } });
    return saida;
  },
};
const fim = (status) => nota("turn/completed", { turn: { id: turnId, status, error: null, items: [] } });

const RESPOSTAS = {
  initialize: { userAgent: "falso", platformFamily: "windows", platformOs: "windows" },
  "account/read": { account: { type: "chatgpt", email: "aluno@exemplo.com", planType: "plus" }, requiresOpenaiAuth: true },
  "account/rateLimits/read": { rateLimits: { limitId: "codex", primary: { usedPercent: 5, windowDurationMins: 300, resetsAt: 1900000000 }, secondary: null } },
  "config/read": { config: { mcp_servers: {} }, origins: {}, layers: null },
  "model/list": { data: [] },
  "thread/start": { thread: { id: threadId, path: null } },
  "thread/resume": { thread: { id: threadId, path: null } },
  "turn/start": { turn: { id: turnId, status: "inProgress", error: null, items: [] } },
  "turn/interrupt": {},
};
createInterface({ input: process.stdin }).on("line", (linha) => {
  const m = JSON.parse(linha);
  if (!m.method) return void esperando.get(m.id)?.(m.result ?? { decision: "decline" });
  if (m.id === undefined) return;
  if (!RESPOSTAS[m.method]) return mandar({ id: m.id, error: { code: -32601, message: "método desconhecido" } });
  mandar({ id: m.id, result: RESPOSTAS[m.method] });
  if (m.method === "turn/interrupt") fim("interrupted");
  if (m.method !== "turn/start") return;
  atender(m.params.input[0].text, mao)
    .catch((e) => (e.message === "negado" ? "Você negou, então parei aqui." : `Não consegui: ${e.message}`))
    .then((text) => {
      nota("item/completed", { item: { type: "agentMessage", id: `m${++n}`, text } });
      fim("completed");
    });
}).on("close", () => process.exit(0));
