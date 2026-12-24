import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

// Cada função exportada de um arquivo "use server" é uma rota pública. Todas precisam de guarda.
const pasta = new URL("../src/server/", import.meta.url);
const arquivos = readdirSync(pasta).filter((a) => readFileSync(new URL(a, pasta), "utf8").startsWith('"use server"'));

test("toda ação do servidor começa pela guarda", () => {
  expect(arquivos.sort()).toEqual(["acoes-admin.ts", "acoes-aparelhos.ts", "acoes-conta.ts", "acoes-pagamento.ts", "acoes-turmas.ts"]);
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

// Next 15: com `loading.tsx` na mesma pasta, a tela com formulário de ação não recebe a resposta e fica em "Aguarde".
test("página com formulário de ação não tem loading.tsx ao lado", () => {
  const app = new URL("../src/app/", import.meta.url);
  const pastas = (readdirSync(app, { recursive: true }) as string[]).filter((a) => a.endsWith("loading.tsx")).map((a) => a.replaceAll("\\", "/").replace("loading.tsx", ""));
  expect(pastas.length).toBeGreaterThan(0);
  for (const pasta of pastas) {
    expect(readFileSync(new URL(`${pasta}page.tsx`, app), "utf8"), pasta).not.toMatch(/FormAcao|server\/acoes|TrocarSenha/);
  }
});

// A trava de vagas só vale se ninguém entrar numa turma por fora dela.
test("só server/vagas.ts põe alguém numa turma", () => {
  const src = new URL("../src/", import.meta.url);
  const quem = (readdirSync(src, { recursive: true }) as string[])
    .filter((a) => /\.tsx?$/.test(a))
    .filter((a) => /cohortMember\.(create|createMany|upsert|update)|membros:\s*\{\s*(create|connect)/.test(readFileSync(new URL(a.replaceAll("\\", "/"), src), "utf8")))
    .map((a) => a.replaceAll("\\", "/"));
  expect(quem).toEqual(["server/vagas.ts"]);
});
