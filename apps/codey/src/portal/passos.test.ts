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
const ANA = "conta-da-ana-000000";
const BETO = "conta-do-beto-000000";
const fila = (onde: string) => {
  const f = criarFilaDePassos(onde, calado);
  return { ...f, adicionar: (x: Parameters<typeof f.adicionar>[0], conta = ANA) => f.adicionar(x, conta), enviar: (p: Pedir, k: string) => f.enviar(p, k, ANA) };
};

test("a fila sobrevive a fechar o app, não repete passo e só esvazia com a confirmação", async () => {
  const onde = arquivo();
  const a = fila(onde);
  for (const n of [1, 1, 2, 3]) assert.equal(a.adicionar(passo(n)), true);
  assert.equal(a.tamanho(), 3);
  const semNet = falar([{ status: 200, dados: { resultado: "gravado" } }, { status: 0, dados: undefined }]);
  assert.equal(await a.enviar(semNet.pedir, "k"), "sem-resposta");
  const b = fila(onde);
  assert.equal(b.tamanho(), 2);
  const ok = falar([{ status: 200, dados: { resultado: "repetido" } }]);
  assert.equal(await b.enviar(ok.pedir, "k"), "vazia");
  assert.deepEqual(ok.vistos.map((x) => x.missao.passo), [2, 3]);
  assert.deepEqual(JSON.parse(readFileSync(onde, "utf8")), []);
});

test("200 sem confirmação de verdade não apaga nada", async () => {
  const f = fila(arquivo());
  f.adicionar(passo(1));
  for (const dados of [undefined, {}, { resultado: "ok" }]) assert.equal(await f.enviar(falar([{ status: 200, dados }]).pedir, "k"), "sem-resposta");
  assert.equal(f.tamanho(), 1);
});

test("422 sai da fila, menos data no futuro (vai de novo com a hora do portal) e missão ainda não publicada", async () => {
  const f = fila(arquivo());
  for (const n of [1, 2, 3, 4]) f.adicionar(passo(n));
  const nao = (resultado: string, agora = "2026-12-24T09:00:00.000Z") => ({ status: 422, dados: { resultado, agora } });
  const p = falar([nao("projetos-demais"), nao("passo-invalido"), nao("data-no-futuro"), { status: 200, dados: { resultado: "gravado" } }, nao("data-no-futuro"), nao("data-no-futuro")]);
  assert.equal(await f.enviar(p.pedir, "k"), "aguardar");
  assert.equal(p.vistos[3].feitoEm, "2026-12-24T09:00:00.000Z");
  assert.equal(f.tamanho(), 1, "o que continua no futuro fica para depois");
});

test("missão que o portal ainda não publicou fica na fila sem travar as outras", async () => {
  const f = fila(arquivo());
  for (const n of [1, 2]) f.adicionar(passo(n));
  const p = falar([{ status: 422, dados: { resultado: "missao-desconhecida" } }]);
  assert.equal(await f.enviar(p.pedir, "k"), "adiada");
  assert.deepEqual([p.vistos.length, f.tamanho()], [2, 1]);
  assert.equal(await f.enviar(falar([]).pedir, "k"), "vazia");
});

test("chave recusada, conta suspensa e excesso param sem perder nada; pedidos juntos viram uma rodada", async () => {
  const f = fila(arquivo());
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

test("cada passo só vai para a conta que o fez; sem conta, vai para a primeira que conectar", async () => {
  const onde = arquivo();
  const f = criarFilaDePassos(onde, calado);
  f.adicionar(passo(1)); // sem nenhuma conta
  f.adicionar(passo(2), ANA);
  f.adicionar(passo(3), BETO);
  f.adicionar(passo(2), BETO); // o mesmo passo, feito por outra pessoa, é outro
  assert.equal(f.tamanho(), 4);

  // Beto conecta primeiro: leva o que era dele e o que não era de ninguém.
  f.adotar(BETO);
  const beto = falar([]);
  assert.equal(await f.enviar(beto.pedir, "k", BETO), "vazia");
  assert.deepEqual(beto.vistos.map((x) => x.missao.passo), [1, 3, 2]);
  assert.ok(beto.vistos.every((x) => !("conta" in x)), "a marca não sobe na mensagem");

  // O passo da Ana continua no disco, mesmo depois de fechar o app, e não entra na conta do Beto.
  const g = criarFilaDePassos(onde, calado);
  assert.deepEqual([g.tamanho(), g.tamanho(ANA), g.tamanho(BETO)], [1, 1, 0]);
  g.adotar(BETO);
  const nada = falar([]);
  assert.equal(await g.enviar(nada.pedir, "k", BETO), "vazia");
  assert.equal(nada.vistos.length, 0);
  const ana = falar([]);
  assert.equal(await g.enviar(ana.pedir, "k", ANA), "vazia");
  assert.deepEqual([ana.vistos.length, g.tamanho()], [1, 0]);
});

test("fila antiga em disco continua lida; marca estragada é recusada; a provisória vira a conta", async () => {
  const onde = arquivo();
  writeFileSync(onde, JSON.stringify([{ ...passo(1), versao: 1, tipo: "passo-feito" }, { ...passo(2), versao: 1, tipo: "passo-feito", conta: "a@b.com" }, { ...passo(3), versao: 1, tipo: "passo-feito", conta: "chave:0123456789abcdef" }]));
  const f = criarFilaDePassos(onde, calado);
  assert.equal(f.tamanho(), 2);
  f.adotar(ANA, "chave:0123456789abcdef");
  const p = falar([]);
  assert.equal(await f.enviar(p.pedir, "k", ANA), "vazia");
  assert.equal(p.vistos.length, 2);
});
