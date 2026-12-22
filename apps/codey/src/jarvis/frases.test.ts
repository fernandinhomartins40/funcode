import { test } from "node:test";
import assert from "node:assert/strict";
import { criarDivisor, limpar } from "./frases.js";

const dividir = (pedacos: string[]) => {
  const d = criarDivisor();
  return [...pedacos.flatMap((p) => d.adicionar(p)), ...d.finalizar()];
};

test("divisor: abreviações, decimais, arquivos e resto no fim", () => {
  assert.deepEqual(dividir(["O Sr. Luiz pediu ", "a versão 1.5 do app.ts. Fe", "ito? Sim! E o resto"]), [
    "O Sr. Luiz pediu a versão 1.5 do app.ts.",
    "Feito?",
    "Sim!",
    "E o resto",
  ]);
  assert.deepEqual(dividir(["Veja, ex. o Dr. Silva… Pronto."]), ["Veja, ex. o Dr. Silva…", "Pronto."]);
  // Ponto no fim do pedaço espera o próximo: pode ser decimal ou arquivo.
  const d = criarDivisor();
  assert.deepEqual(d.adicionar("Versão 2."), []);
  assert.deepEqual(d.adicionar("5 pronta. "), ["Versão 2.5 pronta."]);
});

test("divisor: limpa markdown, listas, código e quebra de linha", () => {
  assert.deepEqual(dividir(["# Status\n- **Loja**: rodando `npm test`\n1. Veja o [site](http://x.y)\n```\ncodigo()\n```\nFim"]), [
    "Status",
    "Loja: rodando npm test",
    "Veja o site",
    "Fim",
  ]);
  assert.equal(limpar("> *oi*"), "oi");
});
