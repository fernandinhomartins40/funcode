import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { EXERCICIOS_EXEMPLO } from "./exemplo.js";
import { MISSAO_DE_TESTE } from "./missao-de-teste.js";

// Os contratos de verdade, quando o workspace está instalado (o zod deles vem do pnpm da raiz).
const contratos = fileURLToPath(new URL("../../../../packages/contratos/", import.meta.url));
const temContratos = existsSync(`${contratos}node_modules/zod`);

test("o exemplo passa nos contratos", { skip: temContratos ? false : "contratos sem instalar (pnpm install na raiz)" }, async () => {
  const c = await import(pathToFileURL(`${contratos}src/index.ts`).href);
  c.missao.parse(MISSAO_DE_TESTE);
  for (const e of EXERCICIOS_EXEMPLO) c.exercicio.parse(e);
});

test("a missão de teste aponta para os exercícios que existem, um de cada tipo", () => {
  assert.deepEqual(MISSAO_DE_TESTE.exercicios, EXERCICIOS_EXEMPLO.map((e) => e.id));
  assert.equal(new Set(EXERCICIOS_EXEMPLO.map((e) => e.tipo)).size, 4);
});
