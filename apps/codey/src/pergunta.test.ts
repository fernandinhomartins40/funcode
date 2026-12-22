import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Motor, OpcoesTurno, ResultadoTurno } from "./motores/contrato.js";

process.env.CODEY_DADOS = mkdtempSync(join(tmpdir(), "pergunta-"));
const { perguntar } = await import("./pergunta.js");

async function pedir(turno: (op: OpcoesTurno) => Promise<ResultadoTurno>, extra: { sinal?: AbortSignal; prazoMs?: number } = {}) {
  const partes: string[] = [];
  const pedidos: OpcoesTurno[] = [];
  const motor = { provedor: "claude", conversa: true, executarTurno: (op: OpcoesTurno) => (pedidos.push(op), turno(op)) } as unknown as Motor;
  const r = await perguntar({ motor, conta: { id: "c", nome: "Pessoal", pasta: "x", provedor: "claude" }, sistema: "s", texto: "oi", sinal: new AbortController().signal, prazoMs: 5000, aoTexto: (t) => partes.push(t), ...extra });
  return { r, partes, pedidos };
}

test("pedaços na ordem, sem repetir o bloco inteiro; dois blocos ficam separados", async () => {
  const { r, partes, pedidos } = await pedir(async ({ eventos: e }) => {
    for (const t of ["Oi", "Oi. Tudo"]) e.parcial!(t);
    e.texto("Oi. Tudo bem?");
    e.parcial!("Outro");
    e.texto("Outro bloco");
    return { ok: true, resumo: "Outro bloco" };
  });
  assert.deepEqual([r, partes], [{ ok: true, texto: "Oi. Tudo bem?\nOutro bloco" }, ["Oi", ". Tudo", " bem?", "\n", "Outro", " bloco"]]);
  assert.deepEqual([pedidos[0].conversa, pedidos[0].semPedir, pedidos[0].mcp, pedidos[0].chaveApi], [{ sistema: "s" }, undefined, undefined, undefined]);
  assert.deepEqual(await pedidos[0].eventos.pedirPermissao({ ferramenta: "Bash", resumo: "x", podeSempre: true }, pedidos[0].sinal), { permitir: false });
});

test("resposta sem pedaços vale no fim; se o turno falhou, o texto era aviso do programa e não é falado", async () => {
  assert.deepEqual((await pedir(async (op) => (op.eventos.texto("Oi."), { ok: true, resumo: "Oi." }))).partes, ["Oi."]);
  const { r, partes } = await pedir(async (op) => (op.eventos.texto("You've hit your limit · resets 3pm"), { ok: false, erro: "O turno terminou com erro: You've hit your limit · resets 3pm" }));
  assert.deepEqual([partes, r.motivo], [[], "limite"]);
});

test("login, limite com horário e queda viram uma frase, um pedido só", async () => {
  const volta = Date.now() + 3 * 24 * 3600_000;
  const lim = await pedir(async (op) => (op.eventos.limite({ recusado: true, renovaEm: volta }), { ok: false, limiteAtingido: true, erro: "x" }));
  assert.match(lim.r.erro!, /^O limite de uso da conta Claude Pessoal acabou\. Ele volta em \d\d\/\d\d às \d\d:\d\d\.$/);
  const sem = await pedir(async () => ({ ok: false, erro: "Conta Claude sem login. Clique em Entrar na conta." }));
  assert.deepEqual([sem.r.motivo, /Ajustes, depois Contas/.test(sem.r.erro!)], ["login", true]);
  const caiu = await pedir(async () => ({ ok: false, erro: "Erro: token=abcdef123456 caiu" }));
  assert.equal(caiu.r.erro, "O Claude parou antes de terminar: token=*** caiu. Não tentei de novo sozinho.");
  assert.equal(caiu.pedidos.length, 1);
  const cru = await pedir(async () => ({ ok: false, erro: 'Codex: {"error":{"message":"modelo indisponível","type":"x"}}' }));
  assert.equal(cru.r.erro, "O Claude parou antes de terminar: modelo indisponível. Não tentei de novo sozinho.");
});

test("cancelar e passar do prazo param o turno; nada chega depois", async () => {
  const preso = (op: OpcoesTurno) =>
    new Promise<ResultadoTurno>((ok) => {
      op.eventos.parcial!("Uma. ");
      op.sinal.addEventListener("abort", () => (op.eventos.parcial!("Uma. Duas."), ok({ ok: false, erro: "Interrompido." })));
    });
  const c = new AbortController();
  setTimeout(() => c.abort(), 10);
  const cancelado = await pedir(preso, { sinal: c.signal });
  assert.deepEqual([cancelado.r, cancelado.partes], [{ ok: false, texto: "Uma. ", motivo: "cancelada" }, ["Uma. "]]);
  const lento = await pedir(preso, { prazoMs: 20 });
  assert.deepEqual([lento.r.motivo, lento.partes], ["prazo", ["Uma. "]]);
});
