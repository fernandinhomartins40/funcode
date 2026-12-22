import { test } from "node:test";
import assert from "node:assert/strict";
import { matarArvore, type SaidaMatar } from "./processos.js";

const OK: SaidaMatar = { codigo: 0, erro: "" };
const falha = (erro: string): SaidaMatar => ({ codigo: 255, erro });

test("taskkill que falha é repetido até o processo sair", async () => {
  const vivos = new Set([10]);
  let vezes = 0;
  const r = await matarArvore(10, {
    taskkill: async () => (++vezes < 2 ? falha("ERRO: acesso negado.") : (vivos.delete(10), OK)),
    vivo: (p) => vivos.has(p),
  });
  assert.deepEqual([r, vezes], [undefined, 2]);
});

test("código de erro com todos mortos não é falha (um saiu sozinho no meio)", async () => {
  let vezes = 0;
  const r = await matarArvore(10, { taskkill: async () => (vezes++, falha("ERRO: o processo com PID 11 (processo filho de PID 10) não pôde ser finalizado.\r\nRazão: não há ocorrência.")), vivo: () => false });
  assert.deepEqual([r, vezes], [undefined, 1]);
});

test("filho que ficou é tentado pelo PID dele; o pai citado na linha não conta", async () => {
  const pedidos: number[] = [];
  const vivos = new Set([11]);
  const r = await matarArvore(10, {
    taskkill: async (p) => (pedidos.push(p), p === 11 ? (vivos.delete(11), OK) : falha("ERROR: The process with PID 11 (child process of PID 10) could not be terminated.")),
    vivo: (p) => vivos.has(p),
  });
  assert.deepEqual([r, pedidos], [undefined, [10, 11]]);
});

test("esgotadas as tentativas, diz qual PID ficou", async () => {
  let vezes = 0;
  const r = await matarArvore(10, { taskkill: async () => (vezes++, { codigo: null, erro: "spawn taskkill ENOENT" }), vivo: () => true });
  assert.equal(vezes, 3);
  assert.match(r ?? "", /PID 10\)/);
});
