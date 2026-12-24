import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { criarExercicios } from "./exercicios.js";
import type { Pedir, Resposta } from "./http.js";

const pasta = () => mkdtempSync(join(tmpdir(), "resp-"));
const calado = () => {};
const ANA = "conta-da-ana-000000";
const BETO = "conta-do-beto-000000";
const falar = (respostas: Resposta[] = []) => {
  const vistos: any[] = [];
  const pedir: Pedir = async (_m, _c, op) => (vistos.push(op!.corpo), respostas.shift() ?? { status: 200, dados: { resultado: "gravado" } });
  return { pedir, vistos };
};
const diz = (status: number, resultado?: string): Resposta => ({ status, dados: resultado && { resultado } });

test("o acerto fica guardado, não repete e só sai da fila com a confirmação", async () => {
  const onde = pasta();
  const a = criarExercicios(onde, calado);
  a.acertou("s01-e1", 1, "x", ANA);
  a.acertou("s01-e1", 1, "x", ANA);
  assert.equal(a.fila.tamanho(), 1);
  for (const r of [diz(0), diz(404), diz(200), diz(200, "ok"), diz(409), diz(422, "outra")]) assert.equal(await a.fila.enviar(falar([r]).pedir, "k", ANA), "sem-resposta");
  const b = criarExercicios(onde, calado);
  assert.deepEqual([b.fila.tamanho(), [...b.resolvidos(ANA)]], [1, ["s01-e1@1"]]);
  const p = falar([diz(200, "repetido")]);
  assert.equal(await b.fila.enviar(p.pedir, "k", ANA), "vazia");
  assert.deepEqual(p.vistos, [{ versao: 1, tipo: "exercicio-feito", exercicio: { id: "s01-e1", versao: 1 }, resposta: "x" }]);
});

test("o que o portal ainda não pode receber não se perde nem trava os outros; o recusado sai", async () => {
  const f = criarExercicios(pasta(), calado);
  for (const n of [1, 2, 3, 4, 5, 6]) f.acertou(`s01-e${n}`, 1, n, ANA);
  const p = falar([diz(409, "desconhecido"), diz(409, "versao-nova"), diz(409, "sem-acesso"), diz(422, "resposta-errada"), diz(422, "versao-antiga"), diz(200, "gravado")]);
  assert.equal(await f.fila.enviar(p.pedir, "k", ANA), "adiada");
  assert.deepEqual([p.vistos.length, f.fila.tamanho()], [6, 3]);
  assert.equal(await f.fila.enviar(falar().pedir, "k", ANA), "vazia");
});

test("cada conta vê o que é dela; o feito sem conta vai para a primeira que conectar", async () => {
  const onde = pasta();
  const f = criarExercicios(onde, calado);
  f.acertou("s01-e1", 1, "x", undefined);
  assert.deepEqual([...f.resolvidos("")], ["s01-e1@1"]);
  f.adotar(ANA);
  assert.deepEqual([[...f.resolvidos(ANA)], [...f.resolvidos("")], [...f.resolvidos(BETO)]], [["s01-e1@1"], [], []]);
  assert.equal(f.receber(BETO, [{ id: "s01-e2", versao: 1 }]), true);
  assert.equal(f.receber(BETO, [{ id: "s01-e2", versao: 1 }]), false, "nada novo");
  for (const torta of [null, {}, [{ id: "../x", versao: 1 }], [{ id: "s01-e3", versao: 1, resposta: 1 }]]) assert.equal(f.receber(BETO, torta), null);
  assert.deepEqual([...f.resolvidos(ANA)], ["s01-e1@1"]);
  const beto = falar();
  assert.equal(await f.fila.enviar(beto.pedir, "k", BETO), "vazia");
  assert.equal(beto.vistos.length, 0, "o acerto da Ana não sobe para o Beto");
});

test("arquivo estragado ou mexido não derruba nem deixa entrar o que não vale", () => {
  const onde = pasta();
  writeFileSync(join(onde, "exercicios.json"), "{");
  writeFileSync(join(onde, "respostas.json"), JSON.stringify([{ versao: 1, tipo: "exercicio-feito", exercicio: { id: "s01-e1", versao: 1 }, resposta: 1, acertou: true }, 3]));
  const f = criarExercicios(onde, calado);
  assert.deepEqual([f.fila.tamanho(), f.resolvidos("").size], [0, 0]);
  f.acertou("s01-e1", 1, 1, undefined);
  assert.ok(readFileSync(join(onde, "exercicios.json"), "utf8").includes("s01-e1@1"));
});
