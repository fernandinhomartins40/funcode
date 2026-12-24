import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import test from "node:test";
import { conferirResposta, exercicioFeito, respostaCerta } from "@funcode/contratos";
import { lerSemanas } from "../copiar-para-codey.mjs";

const reais = lerSemanas().flatMap((s) => s.exercicios);

test("todo exercício real aceita a própria resposta certa e recusa as erradas", () => {
  assert.ok(reais.length >= 8);
  assert.deepEqual([...new Set(reais.map((e) => e.tipo))].sort(), ["caca-ao-erro", "complete", "ordene", "preveja-o-resultado"]);
  for (const e of reais) {
    const certa = respostaCerta(e);
    assert.equal(conferirResposta(e, certa).correta, true, e.id);
    const erradas = e.tipo === "caca-ao-erro" ? [certa === 1 ? 2 : 1] : e.tipo === "ordene" ? [[...e.itens].reverse()] : e.opcoes.filter((o) => o !== certa);
    for (const r of erradas) assert.equal(conferirResposta(e, r).correta, false, e.id);
    for (const torta of [null, undefined, true, {}, 0, 101, 1.5, "não é opção", [], ["a", "b", "c"]]) assert.equal(conferirResposta(e, torta), null, `${e.id}: ${JSON.stringify(torta)}`);
    const mensagem = { versao: 1, tipo: "exercicio-feito", exercicio: { id: e.id, versao: e.versao }, resposta: certa };
    assert.deepEqual(exercicioFeito.parse(mensagem), mensagem);
    assert.equal(exercicioFeito.safeParse({ ...mensagem, acertou: true }).success, false, "o Codey não diz que acertou");
  }
});
