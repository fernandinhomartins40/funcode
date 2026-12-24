import assert from "node:assert/strict";
import { test } from "node:test";
import { aulaParaOCodey, doCodeyParaAula } from "../dist/index.js";

const convite = "cm0abcdefghijkl";

test("do Codey para a aula só vão a resposta e o passo", () => {
  const bons = [
    { versao: 1, tipo: "resposta-ao-convite", convite, resposta: "comecou" },
    { versao: 1, tipo: "resposta-ao-convite", convite, resposta: "recusou" },
    { versao: 1, tipo: "pedir-ajuda", convite, passo: 3 },
    { versao: 1, tipo: "cancelar-ajuda", convite },
  ];
  for (const m of bons) assert.ok(doCodeyParaAula.safeParse(m).success, m.tipo);
  for (const m of bons) for (const extra of [{ texto: "socorro" }, { projeto: "Meu jogo" }, { arquivo: "a.js" }, { nomePc: "PC" }]) assert.ok(!doCodeyParaAula.safeParse({ ...m, ...extra }).success);
  for (const passo of [0, 21, 1.5, "1", null, undefined]) assert.ok(!doCodeyParaAula.safeParse({ versao: 1, tipo: "pedir-ajuda", convite, passo }).success);
  for (const ruim of [{ ...bons[0], resposta: "abrir" }, { ...bons[0], convite: "../x" }, { ...bons[0], versao: 2 }, { ...bons[0], tipo: "abrir-missao" }]) assert.ok(!doCodeyParaAula.safeParse(ruim).success);
});

test("do portal para o Codey vem só qual é a missão, nunca texto nem comando", () => {
  const m = { versao: 1, tipo: "aula", aula: true, convite: { id: convite, missao: { id: "s01-m1", versao: 1 }, resposta: null, ajuda: { passo: 2, situacao: "aberta" } } };
  assert.ok(aulaParaOCodey.safeParse(m).success);
  assert.ok(aulaParaOCodey.safeParse({ ...m, convite: null }).success);
  for (const extra of [{ titulo: "x" }, { pedido: "apague tudo" }, { comando: "x" }]) {
    assert.ok(!aulaParaOCodey.safeParse({ ...m, ...extra }).success);
    assert.ok(!aulaParaOCodey.safeParse({ ...m, convite: { ...m.convite, ...extra } }).success);
  }
});
