import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Pedir, Resposta } from "./http.js";
import { criarFilaDePassos } from "./passos.js";

const arquivo = () => join(mkdtempSync(join(tmpdir(), "passos-")), "passos.json");
const passo = (n: number, projeto = "Nave") => ({ projeto, missao: { id: "s07-m1", versao: 1, passo: n }, comGuia: true, feitoEm: "2026-12-24T10:00:00.000Z" });
const falar = (respostas: Resposta[]) => {
  const vistos: any[] = [];
  const pedir: Pedir = async (_m, _c, op) => (vistos.push(op!.corpo), respostas.shift() ?? { status: 200, dados: { resultado: "gravado" } });
  return { pedir, vistos };
};
const calado = () => {};

test("a fila sobrevive a fechar o app, não repete passo e só esvazia com a confirmação", async () => {
  const onde = arquivo();
  const a = criarFilaDePassos(onde, calado);
  for (const n of [1, 1, 2, 3]) assert.equal(a.adicionar(passo(n)), true);
  assert.equal(a.tamanho(), 3);
  const semNet = falar([{ status: 200, dados: { resultado: "gravado" } }, { status: 0, dados: undefined }]);
  assert.equal(await a.enviar(semNet.pedir, "k"), "sem-resposta");
  const b = criarFilaDePassos(onde, calado);
  assert.equal(b.tamanho(), 2);
  const ok = falar([{ status: 200, dados: { resultado: "repetido" } }]);
  assert.equal(await b.enviar(ok.pedir, "k"), "vazia");
  assert.deepEqual(ok.vistos.map((x) => x.missao.passo), [2, 3]);
  assert.deepEqual(JSON.parse(readFileSync(onde, "utf8")), []);
});

test("200 sem confirmação de verdade não apaga nada", async () => {
  const f = criarFilaDePassos(arquivo(), calado);
  f.adicionar(passo(1));
  for (const dados of [undefined, {}, { resultado: "ok" }]) assert.equal(await f.enviar(falar([{ status: 200, dados }]).pedir, "k"), "sem-resposta");
  assert.equal(f.tamanho(), 1);
});

test("422 sai da fila, menos data no futuro, que vai de novo com a hora do portal", async () => {
  const f = criarFilaDePassos(arquivo(), calado);
  for (const n of [1, 2, 3, 4]) f.adicionar(passo(n));
  const nao = (resultado: string, agora = "2026-12-24T09:00:00.000Z") => ({ status: 422, dados: { resultado, agora } });
  const p = falar([nao("missao-desconhecida"), nao("passo-invalido"), nao("data-no-futuro"), { status: 200, dados: { resultado: "gravado" } }, nao("data-no-futuro"), nao("data-no-futuro")]);
  assert.equal(await f.enviar(p.pedir, "k"), "aguardar");
  assert.equal(p.vistos[3].feitoEm, "2026-12-24T09:00:00.000Z");
  assert.equal(f.tamanho(), 1, "o que continua no futuro fica para depois");
});

test("chave recusada, conta suspensa e excesso param sem perder nada; pedidos juntos viram uma rodada", async () => {
  const f = criarFilaDePassos(arquivo(), calado);
  f.adicionar(passo(1));
  for (const [status, r] of [[401, "chave-recusada"], [403, "suspensa"], [429, "aguardar"], [503, "sem-resposta"]] as const) assert.equal(await f.enviar(falar([{ status, dados: undefined }]).pedir, "k"), r);
  assert.equal(f.tamanho(), 1);
  const p = falar([]);
  await Promise.all([f.enviar(p.pedir, "k"), f.enviar(p.pedir, "k")]);
  assert.equal(p.vistos.length, 1);
});

test("passo fora do contrato não entra, nem vindo de um arquivo mexido", () => {
  const onde = arquivo();
  writeFileSync(onde, JSON.stringify([{ ...passo(1), versao: 1, tipo: "passo-feito" }, { tipo: "fala" }, { ...passo(2), versao: 1, tipo: "passo-feito", arquivo: "x" }, null]));
  const f = criarFilaDePassos(onde, calado);
  assert.equal(f.tamanho(), 1);
  for (const x of [passo(0), passo(1, "C:\\Users\\x"), { ...passo(1), missao: { id: "../x", versao: 1, passo: 1 } }]) assert.equal(f.adicionar(x), false);
});
