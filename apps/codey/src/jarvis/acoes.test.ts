import { test } from "node:test";
import assert from "node:assert/strict";
import { criarLeitorDeAcoes } from "./acoes.js";

/** Lê o texto partido em pedaços de n letras. */
function ler(texto: string, n: number) {
  const l = criarLeitorDeAcoes("k1");
  let falado = "";
  for (let i = 0; i < texto.length; i += n) falado += l.adicionar(texto.slice(i, i + n));
  return { falado: falado + l.finalizar(), acoes: l.acoes };
}

test("ações saem do texto falado, em qualquer corte dos pedaços", () => {
  const texto = 'Certo.\n@acao-k1 {"nome":"lembrar","args":{"projeto":"loja","fato":"usa } e \\"aspas\\""}}\nFim. Fale com ana@escola.com';
  for (const n of [1, 3, 7, 1000]) {
    const r = ler(texto, n);
    assert.equal(r.falado, "Certo.\n\nFim. Fale com ana@escola.com", `pedaços de ${n}`);
    assert.deepEqual(r.acoes, [{ nome: "lembrar", argumentos: '{"projeto":"loja","fato":"usa } e \\"aspas\\""}' }]);
  }
});

test("código errado, JSON cortado e linha sem JSON não viram ação válida nem fala", () => {
  assert.deepEqual(ler('a @acao-zz {"nome":"parar"} b', 4), { falado: "a  b", acoes: [] });
  assert.deepEqual(ler("@acao-k1\noi", 2), { falado: "\noi", acoes: [{ nome: "", argumentos: "" }] });
  const cortado = ler('oi @acao-k1 {"nome":"parar","args":{"projetoId":"lo', 5);
  assert.equal(cortado.falado, "oi ");
  assert.throws(() => JSON.parse(cortado.acoes[0].argumentos));
});
