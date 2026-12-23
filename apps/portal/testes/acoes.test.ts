import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

// Cada função exportada de um arquivo "use server" é uma rota pública. Todas precisam de guarda.
const pasta = new URL("../src/server/", import.meta.url);
const arquivos = readdirSync(pasta).filter((a) => readFileSync(new URL(a, pasta), "utf8").startsWith('"use server"'));

test("toda ação do servidor começa pela guarda", () => {
  expect(arquivos.sort()).toEqual(["acoes-admin.ts", "acoes-conta.ts", "acoes-turmas.ts"]);
  for (const arquivo of arquivos) {
    const fonte = readFileSync(new URL(arquivo, pasta), "utf8");
    expect(fonte, arquivo).not.toMatch(/^export (const|default|\{)/m);
    for (const trecho of fonte.split(/^export async function /m).slice(1)) {
      const corpo = trecho.slice(0, trecho.indexOf("\n}"));
      const primeira = corpo.split("\n").find((l) => l.includes("await "));
      expect(primeira, `${arquivo}: ${trecho.slice(0, trecho.indexOf("("))}`).toMatch(/await exigir(Sessao|Admin|Instrutor)\(/);
    }
  }
});
