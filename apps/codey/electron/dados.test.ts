import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pastaDeDados } from "./dados.js";

test("pasta de dados: codey no AppData, ou a definida em CODEY_DADOS", () => {
  assert.equal(pastaDeDados("C:\\Users\\x\\AppData\\Roaming", undefined), join("C:\\Users\\x\\AppData\\Roaming", "codey"));
  assert.equal(pastaDeDados("C:\\y", "D:\\teste"), "D:\\teste");
});
