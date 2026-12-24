import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { base, chaveFalsa, conteudo, escrever, git, global, novaPasta } from "./de-teste.js";
import { ErroVersao } from "./git-seguro.js";
import { criarVersoes } from "./versoes.js";

function montar(nome?: string, extra: Partial<Parameters<typeof criarVersoes>[0]> = {}) {
  const pasta = novaPasta(nome);
  const v = criarVersoes({ projeto: (id) => (id === "p" ? { id, nome: "Página do João", pasta } : undefined), ocupado: () => false, ...extra });
  const salvar = async (frase: string) => v.salvar("p", { frase, marca: (await v.estado("p")).resumo!.marca });
  return { pasta, v, salvar };
}
const recusa = (status: number, texto?: RegExp) => (e: unknown) => {
  assert.ok(e instanceof ErroVersao, String((e as Error).stack));
  assert.equal(e.status, status, e.message);
  if (texto) assert.match(e.message, texto);
  return true;
};
const semRestos = (pasta: string) => assert.deepEqual(readdirSync(join(pasta, ".git")).filter((x) => x.startsWith("codey-")), []);

test("salvar: resumo, primeira versão com .gitignore, histórico e nomes com espaço e acento", async () => {
  const { pasta, v, salvar } = montar();
  escrever(pasta, { "index.html": "<h1>Oi</h1>\n", "imagens da página/coração é.txt": "a\n", ".env": "X=1\n" });
  let e = await v.estado("p");
  assert.equal(existsSync(join(pasta, ".git")), false, "olhar não cria nada");
  assert.deepEqual(e.resumo!.mudancas.map((m) => [m.caminho, m.como]).sort(), [[".gitignore", "novo"], ["imagens da página/coração é.txt", "novo"], ["index.html", "novo"]]);
  assert.deepEqual(e.resumo!.soAqui, [".env"]);
  assert.equal(e.nomeSugerido, "pagina-do-joao");
  const antiga = e.resumo!.marca;
  escrever(pasta, { "index.html": "<h1>Outro</h1>\n" });
  await assert.rejects(v.salvar("p", { frase: "Cria a página", marca: antiga }), recusa(409, /mudaram/));
  await salvar("Cria a página");
  assert.equal(git(pasta, "status", "--porcelain"), "");
  assert.equal(git(pasta, "log", "--format=%an|%s"), "Aluno de Teste|Cria a página");
  assert.equal(git(pasta, "check-ignore", ".env"), ".env");
  escrever(pasta, { "index.html": "<h1>Azul</h1>\n" });
  e = await v.estado("p");
  assert.equal(e.resumo!.sugestao, "Muda index.html");
  assert.equal(e.faltaEnviar, 1);
  await salvar("Muda o título");
  e = await v.estado("p");
  assert.deepEqual(e.versoes.map((x) => x.frase), ["Muda o título", "Cria a página"]);
  assert.equal(e.resumo!.total, 0);
  const m = await v.mudancasDe("p", e.versoes[0]!.id);
  assert.deepEqual(m.arquivos[0]!.linhas, ["@", "-<h1>Outro</h1>", "+<h1>Azul</h1>"]);
  assert.equal((await v.mudancasDe("p", e.versoes[1]!.id)).total, 3);
  await assert.rejects(salvar("De novo"), recusa(409, /Nada mudou/));
  await assert.rejects(v.mudancasDe("p", "--output=x"), recusa(400));
  await assert.rejects(v.mudancasDe("p", "a".repeat(40)), recusa(404));
});

test("segredo no projeto barra a versão antes de ela existir", async () => {
  const { pasta, v, salvar } = montar();
  escrever(pasta, { "app.js": `const a = 1;\nconst chave = "${chaveFalsa}";\n` });
  await assert.rejects(salvar("Cria o app"), (e: ErroVersao) => {
    recusa(422)(e);
    const [a] = e.dados.achados as { arquivo: string; linha: number }[];
    assert.deepEqual([a!.arquivo, a!.linha], ["app.js", 2]);
    assert.ok(!JSON.stringify(e.dados).includes(chaveFalsa) && !e.message.includes(chaveFalsa));
    return true;
  });
  assert.throws(() => git(pasta, "rev-parse", "HEAD"));
  escrever(pasta, { "app.js": "const a = 1;\n" });
  await assert.rejects(salvar(`Usa ${chaveFalsa}`), recusa(422));
  // Um .env que alguém já tinha posto no Git também barra, mesmo ignorado.
  git(pasta, "add", "app.js");
  escrever(pasta, { ".env": "A=1\n" });
  git(pasta, "add", "-f", ".env");
  git(pasta, "commit", "-qm", "por fora");
  escrever(pasta, { ".env": "A=2\n" });
  await assert.rejects(salvar("Muda"), recusa(422));
});

test("voltar guarda o que não estava salvo, com arquivo novo, não toca no .env e não reescreve o histórico", async () => {
  const { pasta, v, salvar } = montar();
  escrever(pasta, { "index.html": "um\n", "velho.txt": "velho\n" });
  await salvar("Primeira");
  const primeira = (await v.estado("p")).versoes[0]!.id;
  escrever(pasta, { "index.html": "dois\n", "pasta/novo.txt": "n\n" });
  renameSync(join(pasta, "velho.txt"), join(base, "tirado.txt"));
  await salvar("Segunda");
  const segunda = git(pasta, "rev-parse", "HEAD");
  escrever(pasta, { "index.html": "não salvo\n", "rascunho é meu.txt": "trabalho de horas\n", ".env": "SEGREDO=1\n", "node_modules/x/a.js": "x\n" });
  const antes = conteudo(pasta);
  const r = await v.voltar("p", primeira);
  assert.deepEqual([r.guardou, r.criou], [true, true]);
  const depois = conteudo(pasta);
  assert.equal(depois["index.html"], "um\n");
  assert.equal(depois["velho.txt"], "velho\n");
  assert.equal(depois["pasta/novo.txt"], undefined);
  assert.equal(depois["rascunho é meu.txt"], undefined);
  assert.equal(depois[".env"], "SEGREDO=1\n");
  assert.equal(depois["node_modules/x/a.js"], "x\n");
  const e = await v.estado("p");
  assert.deepEqual(e.versoes.map((x) => x.frase), ["Volta para: Primeira", "Segunda", "Primeira"]);
  assert.equal(git(pasta, "rev-parse", "HEAD~1"), segunda);
  assert.equal(e.resumo!.total, 0);
  assert.equal(git(pasta, "status", "--porcelain"), "");
  assert.deepEqual(e.guardados.map((x) => x.frase), ["Antes de voltar para: Primeira"]);
  await v.trazer("p", e.guardados[0]!.id);
  assert.deepEqual(conteudo(pasta), antes, "o guardado traz tudo de volta, byte a byte");
  assert.equal((await v.estado("p")).versoes.length, 3, "trazer não cria versão");
  semRestos(pasta);
});

test("voltar para a última versão só desfaz, e o que estava separado com git add também é guardado", async () => {
  const { pasta, v, salvar } = montar();
  escrever(pasta, { "a.txt": "1\n" });
  await salvar("Primeira");
  escrever(pasta, { "a.txt": "separado\n" });
  git(pasta, "add", "a.txt");
  escrever(pasta, { "a.txt": "na pasta\n" });
  const id = git(pasta, "rev-parse", "HEAD");
  const r = await v.voltar("p", id);
  assert.deepEqual([r.guardou, r.criou], [true, false]);
  assert.equal(conteudo(pasta)["a.txt"], "1\n");
  const g = (await v.estado("p")).guardados[0]!.id;
  assert.equal(git(pasta, "show", `${g}:a.txt`), "na pasta");
  assert.equal(git(pasta, "show", `${g}^2:a.txt`), "separado");
  await assert.rejects(v.voltar("p", id), recusa(409, /já está igual/));
});

test("falha em qualquer ponto da volta deixa o projeto como estava", async () => {
  let quebrar = 0;
  const { pasta, v, salvar } = montar("Falha no meio", { aoMover: (n) => { if (n === quebrar) throw new Error("disco"); } });
  escrever(pasta, { "a.txt": "1\n", "b/c.txt": "1\n", "some.txt": "1\n" });
  await salvar("Primeira");
  const id = git(pasta, "rev-parse", "HEAD");
  escrever(pasta, { "a.txt": "2\n", "b/c.txt": "2\n", "d/e.txt": "2\n" });
  renameSync(join(pasta, "some.txt"), join(base, "some-daqui.txt"));
  await salvar("Segunda");
  escrever(pasta, { "a.txt": "não salvo\n", "novo.txt": "novo\n" });
  const [antes, cabeca, situacao] = [conteudo(pasta), git(pasta, "rev-parse", "HEAD"), git(pasta, "status", "--porcelain")];
  let falhas = 0;
  for (quebrar = 1; quebrar < 30; quebrar++) {
    const ok = await v.voltar("p", id).then(() => true, (e) => recusa(500)(e) && false);
    if (ok) break;
    falhas++;
    assert.deepEqual(conteudo(pasta), antes, `passo ${quebrar}`);
    assert.equal(git(pasta, "rev-parse", "HEAD"), cabeca);
    assert.equal(git(pasta, "status", "--porcelain"), situacao);
    semRestos(pasta);
  }
  assert.ok(falhas >= 6, String(falhas));
  assert.equal(conteudo(pasta)["a.txt"], "1\n");
});

test("app fechado no meio da volta: a próxima abertura desfaz", async () => {
  const { pasta, v, salvar } = montar();
  escrever(pasta, { "a.txt": "agora\n", "b.txt": "agora\n" });
  await salvar("Primeira");
  const dir = join(pasta, ".git", "codey-volta-1");
  mkdirSync(join(dir, "antes"), { recursive: true });
  mkdirSync(join(dir, "novo"));
  renameSync(join(pasta, "a.txt"), join(dir, "antes", "0"));
  renameSync(join(pasta, "b.txt"), join(dir, "antes", "1"));
  writeFileSync(join(pasta, "a.txt"), "da versão antiga\n");
  writeFileSync(join(dir, "novo", "b.txt"), "da versão antiga\n");
  writeFileSync(join(dir, "plano.json"), JSON.stringify({ tirar: ["a.txt", "b.txt"], por: ["a.txt", "b.txt"], ramo: "main", antes: git(pasta, "rev-parse", "HEAD") }));
  await v.arrumar("p");
  assert.equal(conteudo(pasta)["a.txt"], "agora\n");
  assert.equal(conteudo(pasta)["b.txt"], "agora\n");
  semRestos(pasta);
});

test("arquivo aberto e travado por outro programa: nada muda", { skip: process.platform !== "win32" }, async () => {
  const { spawn } = await import("node:child_process");
  const { pasta, v, salvar } = montar();
  escrever(pasta, { "a.txt": "1\n", "b.txt": "1\n" });
  await salvar("Primeira");
  const id = git(pasta, "rev-parse", "HEAD");
  escrever(pasta, { "a.txt": "2\n", "b.txt": "2\n" });
  await salvar("Segunda");
  const p = spawn("powershell.exe", ["-NoProfile", "-Command", "$f=[IO.File]::Open($env:ALVO,'Open','Read','Read'); 'pronto'; [Console]::In.ReadLine() | Out-Null; $f.Close()"], { env: { ...process.env, ALVO: join(pasta, "b.txt") }, stdio: ["pipe", "pipe", "ignore"] });
  await new Promise((ok) => p.stdout.once("data", ok));
  try {
    await assert.rejects(v.voltar("p", id), recusa(409, /aberto em outro programa/));
    assert.deepEqual([conteudo(pasta)["a.txt"], conteudo(pasta)["b.txt"]], ["2\n", "2\n"]);
  } finally {
    p.stdin.end("\n");
    await new Promise((ok) => p.once("close", ok));
  }
  await v.voltar("p", id);
  assert.equal(conteudo(pasta)["b.txt"], "1\n");
});

test("repositório hostil: gancho, fsmonitor, filtro, include, assinatura e ajudantes não rodam", async () => {
  const { pasta, v, salvar } = montar("Baixado de alguém");
  escrever(pasta, { "a.txt": "1\n" });
  await salvar("Primeira");
  const id = git(pasta, "rev-parse", "HEAD");
  const prova = join(base, "rodou.txt").replaceAll("\\", "/");
  const mau = `sh -c "echo x >> '${prova}'; cat"`;
  for (const g of ["pre-commit", "commit-msg", "post-commit", "post-checkout", "reference-transaction", "post-index-change", "pre-push", "prepare-commit-msg"])
    escrever(pasta, { [`.git/hooks/${g}`]: `#!/bin/sh\necho ${g} >> '${prova}'\n` });
  escrever(pasta, { "../mau.config": `[core]\n\tfsmonitor = ${mau.replaceAll('"', '\\"')}\n` });
  for (const [k, x] of [["core.fsmonitor", mau], ["core.hooksPath", ".git/hooks"], ["core.sshCommand", mau], ["filter.mau.clean", mau], ["filter.mau.smudge", mau], ["filter.mau.required", "true"], ["diff.mau.textconv", mau], ["diff.mau.command", mau], ["diff.external", mau], ["core.pager", mau], ["core.editor", mau], ["gpg.program", mau], ["commit.gpgSign", "true"], ["credential.helper", `!${mau}`], ["include.path", "../../mau.config"], ["core.alternateRefsCommand", mau], ["core.worktree", base]] as const)
    git(pasta, "config", k, x);
  escrever(pasta, { ".gitattributes": "* filter=mau diff=mau\n", "a.txt": "2\n", "novo.txt": "n\n" });
  await v.estado("p");
  await salvar("Segunda");
  await v.mudancasDe("p", (await v.estado("p")).versoes[0]!.id);
  escrever(pasta, { "a.txt": "3\n" });
  await v.voltar("p", id);
  assert.equal(conteudo(pasta)["a.txt"], "1\n");
  assert.equal(existsSync(prova), false, existsSync(prova) ? readFileSync(prova, "utf8") : "");
});

test("onde o Codey não mexe: dentro de outro Git, .git que aponta para fora, junção pela metade", async () => {
  const fora = novaPasta("Repositório de fora");
  git(fora, "init", "-q", "-b", "main");
  const dentro = join(fora, "projeto");
  mkdirSync(dentro);
  const em = (pasta: string) => criarVersoes({ projeto: () => ({ id: "p", nome: "x", pasta }), ocupado: () => false });
  assert.equal((await em(dentro).estado("p")).problema?.tipo, "dentro-de-outro");
  await assert.rejects(em(dentro).salvar("p", { frase: "abc", marca: "" }), recusa(409));
  assert.equal(existsSync(join(dentro, ".git")), false);
  const apontado = novaPasta("Apontado");
  writeFileSync(join(apontado, ".git"), `gitdir: ${fora}/.git`);
  assert.equal((await em(apontado).estado("p")).problema?.tipo, "ligado-a-outro");
  const { pasta, v, salvar } = montar();
  escrever(pasta, { "a.txt": "1\n" });
  await salvar("Primeira");
  writeFileSync(join(pasta, ".git", "MERGE_HEAD"), "x");
  assert.equal((await v.estado("p")).problema?.tipo, "no-meio");
});

test("atalho para fora do projeto não leva arquivo de fora nem deixa a volta escrever lá", { skip: process.platform !== "win32" }, async () => {
  const { pasta, v, salvar } = montar();
  escrever(pasta, { "a.txt": "1\n", "sub/b.txt": "1\n" });
  await salvar("Primeira");
  const id = git(pasta, "rev-parse", "HEAD");
  const fora = novaPasta("Particular");
  escrever(fora, { "b.txt": "particular\n", "diario.txt": "particular\n" });
  renameSync(join(pasta, "sub"), join(base, "sub-tirada"));
  symlinkSync(fora, join(pasta, "sub"), "junction");
  const e = await v.estado("p");
  assert.ok(!e.resumo!.mudancas.some((m) => m.caminho.includes("diario")), JSON.stringify(e.resumo!.mudancas));
  await v.voltar("p", id).catch((x) => recusa(409)(x));
  assert.deepEqual(conteudo(fora), { "b.txt": "particular\n", "diario.txt": "particular\n" });
});

test("com a IA mexendo não salva nem volta; dois pedidos juntos não se atropelam", async () => {
  let ocupado = false;
  const { pasta, v, salvar } = montar(undefined, { ocupado: () => ocupado });
  escrever(pasta, { "a.txt": "1\n" });
  const marca = (await v.estado("p")).resumo!.marca;
  ocupado = true;
  await assert.rejects(v.salvar("p", { frase: "Primeira", marca }), recusa(409, /IA está mexendo/));
  ocupado = false;
  const [a, b] = await Promise.allSettled([v.salvar("p", { frase: "Primeira", marca }), v.salvar("p", { frase: "Outra", marca })]);
  assert.deepEqual([a.status, b.status], ["fulfilled", "rejected"]);
  escrever(pasta, { "a.txt": "2\n" });
  const vez = salvar("Segunda");
  await v.livre("p");
  await vez;
  assert.equal(git(pasta, "rev-list", "--count", "HEAD"), "2");
});

test("testes do projeto: o que falha não vira versão", async () => {
  const etapa = (ok: boolean) => ({ modo: "rapido", ok, resumo: "", etapas: [{ nome: "Testes", ok, ...(!ok && { erro: "1 falhou" }) }] });
  let ok = false;
  const testar = { comandos: async () => [{ modo: "rapido", nome: "Testes", comando: "npm test" }], rodar: async () => etapa(ok) } as never;
  const { pasta, v } = montar(undefined, { testar, daCasa: () => true });
  escrever(pasta, { "a.txt": "1\n" });
  const e = await v.estado("p");
  assert.deepEqual([e.testes, e.testarAntes], [["npm test"], true]);
  await assert.rejects(v.salvar("p", { frase: "Primeira", marca: e.resumo!.marca, testar: true }), recusa(422, /testes do projeto falharam/));
  assert.equal((await v.estado("p")).versoes.length, 0);
  ok = true;
  assert.equal((await v.salvar("p", { frase: "Primeira", marca: (await v.estado("p")).resumo!.marca, testar: true })).portaoVerde, true);
  escrever(pasta, { "a.txt": "2\n" });
  assert.equal((await v.salvar("p", { frase: "Segunda", marca: (await v.estado("p")).resumo!.marca })).portaoVerde, false);
});

test("a configuração global do Git não é tocada", () => {
  assert.equal(readFileSync(global, "utf8").includes("codey"), false);
});
