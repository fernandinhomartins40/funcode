import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // Não herdar o PostCSS do Next: os testes não processam CSS.
  css: { postcss: {} },
  test: { include: ["testes/**/*.test.ts"], setupFiles: ["./testes/sem-rede.mjs"], fileParallelism: false, testTimeout: 30_000, hookTimeout: 180_000 },
});
