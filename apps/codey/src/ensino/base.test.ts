// As peças do motor, uma a uma: conteúdo do instalador, pasta, modelo, leitura de prova e envios ao GitHub.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import conteudo from "./conteudo.json" with { type: "json" };
import { carregarCatalogo } from "./conteudo.js";
import { enviosAoGithub } from "./envios.js";
import { copiarModelo, temModelo } from "./modelos.js";
import { criarPastaNova, nomeDePasta } from "./pastas.js";
import { acharTexto, MAXIMO_LIDO } from "./provas.js";
import { repositorio } from "./repositorio-falso.js";

const nova = () => mkdtempSync(join(tmpdir(), "missao-"));

const copiador = fileURLToPath(new URL("../../../../packages/contratos/copiar-para-codey.mjs", import.meta.url));
test("as missões do Codey são as de conteudo/semanas", { skip: existsSync(copiador) ? false : "fora do repositório" }, async () => {
  const { lerSemanas } = await import(pathToFileURL(copiador).href);
  assert.deepEqual(conteudo.semanas, lerSemanas(), "rode: pnpm --filter @funcode/contratos copiar");
});

test("o catálogo traz as 12 semanas, e a semana 1 inteira abre", () => {
  const c = carregarCatalogo();
  assert.deepEqual(c.semanas.map((s) => s.numero), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.deepEqual(c.semanas[0].missoes.map((m) => [m.id, m.disponivel]), [["s01-m1", true], ["s01-m2", true]]);
  assert.equal(c.achar("s01-m1", 1)?.titulo, "Sua primeira página");
  assert.equal(c.achar("s01-m1", 99), undefined, "outra versão não serve");
  assert.equal(c.achar("__proto__"), undefined);
  assert.equal(c.depoisDe("s01-m1")?.id, "s01-m2");
  assert.equal(c.depoisDe("s01-m2"), undefined);
});

test("missão fora do contrato fica de fora sem levar as outras", (t) => {
  t.mock.method(console, "error", () => {});
  const boa = conteudo.semanas[0].missoes[0];
  const c = carregarCatalogo([{ numero: 1, titulo: "x", projeto: "y", missoes: [{ ...boa, passos: "nada" }, { ...boa, id: "../fora" }, boa, null] }], () => false);
  assert.deepEqual(c.semanas[0].missoes.map((m) => [m.id, m.disponivel]), [[boa.id, false]]);
});

test("nome de pasta: regras do Windows", () => {
  const casos: [string, string][] = [["Minha Página!", "minha-pagina"], ["CON", "con-projeto"], ["nul.", "nul-projeto"], ["COM1", "com1-projeto"], ["lpt9 ", "lpt9-projeto"], ["Conta", "conta"], ["fim...", "fim"], ["..\\..\\fora", "fora"], ["C:\\Windows", "c-windows"], ["???", "item"], ["a".repeat(39) + " b", "a".repeat(39)]];
  for (const [nome, pasta] of casos) assert.equal(nomeDePasta(nome), pasta, nome);
});

test("pasta repetida ganha número, e a que existe não é tocada", () => {
  const raiz = nova();
  assert.equal(criarPastaNova(raiz, "Loja"), join(raiz, "loja"));
  writeFileSync(join(raiz, "loja", "a.txt"), "meu");
  assert.equal(criarPastaNova(raiz, "LOJA"), join(raiz, "loja-2"));
  writeFileSync(join(raiz, "loja-3"), "um arquivo com o nome");
  assert.equal(criarPastaNova(raiz, "loja"), join(raiz, "loja-4"));
  assert.equal(readFileSync(join(raiz, "loja", "a.txt"), "utf8"), "meu");
  assert.throws(() => criarPastaNova(`C:\\${"x".repeat(155)}`, "loja"), /comprido demais/);
  assert.throws(() => criarPastaNova(join(raiz, "nao-existe"), "loja"), /não deixou criar/);
});

test("modelo: copia, não escreve por cima e não sai da pasta", () => {
  const pasta = nova();
  assert.equal(temModelo("pagina"), true);
  assert.equal(temModelo("jogo-nave"), true);
  assert.equal(temModelo("mundo-3d"), false, "ainda não existe");
  copiarModelo("quiz", pasta, { "src/app.js": "1" });
  assert.equal(readFileSync(join(pasta, "src", "app.js"), "utf8"), "1");
  assert.throws(() => copiarModelo("quiz", pasta, { "src/app.js": "2" }), /EEXIST/);
  assert.throws(() => copiarModelo("quiz", pasta, { "../fora.js": "2" }));
  assert.throws(() => copiarModelo("mundo-3d", pasta), /ainda não existe/);
});

test("arquivo-contem: só texto, só dentro do projeto, com limite de tamanho", async () => {
  const pasta = nova();
  const por = (nome: string, x: string | Buffer) => writeFileSync(join(pasta, nome), x);
  por("index.html", "<h1>Oi</h1>");
  assert.match((await acharTexto(pasta, "index.html", "<h1"))!, /^[0-9a-f]{64}$/);
  assert.equal(await acharTexto(pasta, "index.html", "<h2"), undefined);
  assert.equal(await acharTexto(pasta, "index.html", "<h."), undefined, "o texto não é uma expressão");
  por("w.html", Buffer.from("\ufeff<h1>Oi</h1>", "utf16le"));
  assert.ok(await acharTexto(pasta, "w.html", "<h1"));
  mkdirSync(join(pasta, "pasta.html"));
  for (const x of ["pasta.html", "nao-existe.html", "../index.html", ".env", "C:/Windows/win.ini", "index.html:x"]) assert.equal(await acharTexto(pasta, x, "h"), undefined, x);

  por("grande.html", "<h1");
  truncateSync(join(pasta, "grande.html"), MAXIMO_LIDO);
  assert.ok(await acharTexto(pasta, "grande.html", "<h1"));
  truncateSync(join(pasta, "grande.html"), MAXIMO_LIDO + 1);
  assert.equal(await acharTexto(pasta, "grande.html", "<h1"), undefined);
});

test("arquivo-contem: atalho que sai do projeto não vale; o que fica dentro vale", async () => {
  const pasta = nova();
  const fora = nova();
  writeFileSync(join(fora, "index.html"), "<h1");
  symlinkSync(fora, join(pasta, "site"), "junction"); // junção não pede administrador
  assert.equal(await acharTexto(pasta, "site/index.html", "<h1"), undefined);
  mkdirSync(join(pasta, "de-verdade"));
  writeFileSync(join(pasta, "de-verdade", "index.html"), "<h1");
  symlinkSync(join(pasta, "de-verdade"), join(pasta, "dentro"), "junction");
  assert.ok(await acharTexto(pasta, "dentro/index.html", "<h1"));
  // O próprio projeto pode morar atrás de um atalho.
  symlinkSync(join(pasta, "de-verdade"), join(fora, "projeto"), "junction");
  assert.ok(await acharTexto(join(fora, "projeto"), "index.html", "<h1"));
});

test("salvou-github: conta cada envio que saiu daqui para o GitHub, e só ele", async () => {
  const pasta = nova();
  assert.deepEqual(await enviosAoGithub(pasta), [], "sem Git");
  const git = repositorio(pasta, "https://github.com/exemplo/minha-pagina.git", join(nova(), "la.git"));
  const versao = (n: number) => (writeFileSync(join(pasta, "a.txt"), String(n)), git("add", "."), git("commit", "-qm", `v${n}`), git("rev-parse", "HEAD"));
  const um = versao(1);
  assert.deepEqual(await enviosAoGithub(pasta), [], "salvar só no PC não basta");
  git("push", "-q", "-u", "origin", "main");
  assert.deepEqual(await enviosAoGithub(pasta), [um]);
  const dois = versao(2);
  git("push", "-q");
  assert.deepEqual(await enviosAoGithub(pasta), [um, dois]);
  assert.deepEqual(await enviosAoGithub(pasta, [um]), [dois]);
  git("remote", "set-url", "origin", "https://exemplo.com/github.com/x.git");
  assert.deepEqual(await enviosAoGithub(pasta), [], "outro lugar não é o GitHub");
});
