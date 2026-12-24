import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";
import { readFileSync } from "node:fs";
import { destino, destinoDasMissoes, ler, lerSemanas, validarSemanas } from "../copiar-para-codey.mjs";

test("a cópia dos contratos no Codey é igual à compilada agora", () => {
  assert.deepEqual(
    ler(destino),
    ler(join(import.meta.dirname, "../dist")),
    "Cópia desatualizada em apps/codey/src/contratos. Rode: pnpm --filter @funcode/contratos copiar",
  );
});

test("as missões e os exercícios do Codey são os de conteudo/semanas, e todos passam no contrato", async () => {
  const semanas = lerSemanas();
  assert.deepEqual(
    JSON.parse(readFileSync(destinoDasMissoes, "utf8")).semanas,
    semanas,
    "Missões ou exercícios desatualizados em apps/codey/src/ensino/conteudo.json. Rode: pnpm --filter @funcode/contratos copiar",
  );
  await validarSemanas(semanas);
  const [primeira] = semanas;
  await assert.rejects(validarSemanas([{ ...primeira, missoes: [{ ...primeira.missoes[0], comando: "x" }] }]));
  await assert.rejects(validarSemanas([{ ...primeira, numero: 2 }]));
  assert.ok(primeira.exercicios.length > 0);
  await assert.rejects(validarSemanas([{ ...primeira, exercicios: [] }]), /não existe o exercício/);
  await assert.rejects(validarSemanas([{ ...primeira, missoes: [], exercicios: [{ ...primeira.exercicios[0], resposta: 1 }] }]));
});
