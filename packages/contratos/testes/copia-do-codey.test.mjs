import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";
import { destino, ler } from "../copiar-para-codey.mjs";

test("a cópia dos contratos no Codey é igual à compilada agora", () => {
  assert.deepEqual(
    ler(destino),
    ler(join(import.meta.dirname, "../dist")),
    "Cópia desatualizada em apps/codey/src/contratos. Rode: pnpm --filter @funcode/contratos copiar",
  );
});
