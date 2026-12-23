import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { EXERCICIOS_EXEMPLO, linhasDeAjustes, MISSAO_EXEMPLO, PAINEL_EXEMPLO, VALORES_EXEMPLO } from "./exemplo.js";

// Os contratos de verdade, quando o workspace está instalado (o zod deles vem do pnpm da raiz).
const contratos = fileURLToPath(new URL("../../../../packages/contratos/", import.meta.url));
const temContratos = existsSync(`${contratos}node_modules/zod`);

test("o exemplo passa nos contratos", { skip: temContratos ? false : "contratos sem instalar (pnpm install na raiz)" }, async () => {
  const c = await import(pathToFileURL(`${contratos}src/index.ts`).href);
  c.missao.parse(MISSAO_EXEMPLO);
  c.painel.parse(PAINEL_EXEMPLO);
  for (const e of EXERCICIOS_EXEMPLO) c.exercicio.parse(e);
});

test("a missão aponta para os exercícios que existem, um de cada tipo", () => {
  assert.deepEqual(MISSAO_EXEMPLO.exercicios, EXERCICIOS_EXEMPLO.map((e) => e.id));
  assert.equal(new Set(EXERCICIOS_EXEMPLO.map((e) => e.tipo)).size, 4);
});

test("cada controle do painel tem a sua linha no ajustes.js", () => {
  assert.deepEqual(linhasDeAjustes(VALORES_EXEMPLO).map((l) => l.chave), PAINEL_EXEMPLO.controles.map((c) => c.chave));
  assert.equal(linhasDeAjustes({ ...VALORES_EXEMPLO, velocidade: 200 })[0].texto, "export const velocidade = 200;");
});
