import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

// O Codey fica fora do workspace e usa uma cópia de dist/, só com o Zod instalado.
test("a cópia compilada roda fora do workspace, só com o Zod", (t) => {
  const raiz = join(import.meta.dirname, "..");
  const fora = mkdtempSync(join(tmpdir(), "contratos-"));
  t.after(() => rmSync(fora, { recursive: true, force: true }));
  cpSync(join(raiz, "dist"), join(fora, "contratos"), { recursive: true });
  mkdirSync(join(fora, "node_modules"));
  symlinkSync(realpathSync(join(raiz, "node_modules/zod")), join(fora, "node_modules/zod"), "junction");
  writeFileSync(join(fora, "package.json"), '{"type":"module"}');
  writeFileSync(
    join(fora, "app.js"),
    `import { lerDaNuvem } from "./contratos/index.js";
     console.log(lerDaNuvem('{"versao":1,"tipo":"parar","projeto":"Jogo"}').ok);`,
  );
  const saida = execFileSync(process.execPath, ["app.js"], { cwd: fora, encoding: "utf8" });
  assert.equal(saida.trim(), "true");
});
