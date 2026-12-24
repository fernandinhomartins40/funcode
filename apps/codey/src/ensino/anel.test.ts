import assert from "node:assert/strict";
import { test } from "node:test";
import { anelDoGuia, arcosDoAnel, CICLO, faseDoCiclo, lerGuia } from "./anel.js";
import { MISSAO_DE_TESTE } from "./missao-de-teste.js";

test("um arco por passo, do alto, com o atual e os feitos marcados", () => {
  const arcos = arcosDoAnel({ total: 5, atual: 2, feitos: [0, 1] });
  assert.deepEqual(arcos.map((a) => a.estado), ["feito", "feito", "atual", "falta", "falta"]);
  assert.ok(arcos[0].inicio > -Math.PI / 2 && arcos[0].inicio < -Math.PI / 2 + 0.1);
  for (let i = 1; i < arcos.length; i++) assert.ok(arcos[i].inicio > arcos[i - 1].fim, "há folga entre os arcos");
  assert.ok(arcos.at(-1)!.fim < 1.5 * Math.PI);
});

test("um passo só fecha o anel inteiro; nenhum passo, nenhum arco", () => {
  const [a] = arcosDoAnel({ total: 1, atual: 0, feitos: [] });
  assert.equal(a.fim - a.inicio, Math.PI * 2);
  assert.deepEqual(arcosDoAnel({ total: 0, atual: 0, feitos: [] }), []);
});

test("com guia há anel no passo atual; sem guia não há anel", () => {
  assert.deepEqual(anelDoGuia(true, MISSAO_DE_TESTE, 2), { total: 5, atual: 2, feitos: [] });
  assert.equal(anelDoGuia(false, MISSAO_DE_TESTE, 2), undefined);
  assert.equal(anelDoGuia(true, MISSAO_DE_TESTE, 99)!.atual, 4);
  assert.equal(anelDoGuia(true, MISSAO_DE_TESTE, -3)!.atual, 0);
});

test("o guia começa ligado e lembra quando foi desligado", () => {
  assert.equal(lerGuia(null), true);
  assert.equal(lerGuia("com"), true);
  assert.equal(lerGuia("sem"), false);
});

test("o ciclo segue o que dá para ver do trabalho", () => {
  const fase = (planejando: boolean, trabalhando: boolean, comando?: string) => CICLO[faseDoCiclo({ planejando, trabalhando, comando })];
  assert.equal(fase(false, false), "Pedir");
  assert.equal(fase(true, false), "Planejar");
  assert.equal(fase(false, true), "Criar");
  assert.equal(fase(false, true, "npm test"), "Testar");
  assert.equal(fase(false, true, 'git commit -m "teste"'), "Salvar");
  assert.equal(fase(false, true, "node index.js"), "Criar");
});
