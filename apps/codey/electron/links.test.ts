import assert from "node:assert/strict";
import { test } from "node:test";
import { linkSeguro } from "./links.js";

test("link de fora só abre se for https", () => {
  assert.ok(linkSeguro("https://claude.ai/oauth"));
  for (const u of ["http://exemplo.com", "file:///C:/Windows/System32/cmd.exe", "ms-settings:", "javascript:alert(1)", "\\\\servidor\\pasta", ""]) assert.ok(!linkSeguro(u), u);
});
