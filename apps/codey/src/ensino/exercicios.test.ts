import assert from "node:assert/strict";
import { test } from "node:test";
import { corrigir, embaralhar, mover } from "./exercicios.js";
import { EXERCICIOS_EXEMPLO } from "./exemplo.js";

const [caca, preveja, complete, ordene] = EXERCICIOS_EXEMPLO;

test("corrige os quatro tipos", () => {
  assert.equal(corrigir(caca, 2), true);
  assert.equal(corrigir(caca, 3), false);
  assert.equal(corrigir(preveja, "30"), true);
  assert.equal(corrigir(preveja, "10"), false);
  assert.equal(corrigir(complete, "+"), true);
  assert.equal(corrigir(complete, "-"), false);
  assert.ok(ordene.tipo === "ordene");
  assert.equal(corrigir(ordene, ordene.itens), true);
  assert.equal(corrigir(ordene, [...ordene.itens].reverse()), false);
  assert.equal(corrigir(ordene, ordene.itens.slice(1)), false);
});

test("embaralhar mantém os itens, repete o mesmo resultado e nunca entrega a resposta", () => {
  const itens = ["a", "b", "c"];
  for (let i = 0; i < 200; i++) {
    const saida = embaralhar(itens, `ex-${i}`);
    assert.deepEqual([...saida].sort(), itens);
    assert.notDeepEqual(saida, itens);
    assert.deepEqual(embaralhar(itens, `ex-${i}`), saida);
  }
});

test("mover sobe e desce sem sair das pontas", () => {
  assert.deepEqual(mover([1, 2, 3], 1, -1), [2, 1, 3]);
  assert.deepEqual(mover([1, 2, 3], 1, 1), [1, 3, 2]);
  const l = [1, 2, 3];
  assert.equal(mover(l, 0, -1), l);
  assert.equal(mover(l, 2, 1), l);
});
