import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const aqui = import.meta.dirname;
const copia = join(aqui, "contratos");
const fonte = join(aqui, "../../../packages/contratos/src");
// A mesma conta de packages/contratos/copiar-para-codey.mjs.
const resumo = (pasta: string) =>
  createHash("sha256")
    .update(JSON.stringify(readdirSync(pasta).filter((n) => /\.(ts|js)$/.test(n)).sort().map((n) => [n, readFileSync(join(pasta, n), "utf8").replaceAll("\r\n", "\n")])))
    .digest("hex");
const COMO = "Rode: pnpm --filter @funcode/contratos copiar";

test("a cópia dos contratos não foi mexida à mão", () => {
  assert.equal(resumo(copia), JSON.parse(readFileSync(join(copia, "origem.json"), "utf8")).copia, COMO);
});
test("a cópia dos contratos está em dia com packages/contratos", { skip: !existsSync(fonte) }, () => {
  assert.equal(resumo(fonte), JSON.parse(readFileSync(join(copia, "origem.json"), "utf8")).fonte, COMO);
});
