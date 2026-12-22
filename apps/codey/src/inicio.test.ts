// Primeiro uso: Git (achado fora do PATH, sem tocar na configuração do aluno), pasta dos projetos e o que fica guardado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

const DADOS = mkdtempSync(join(tmpdir(), "inicio-"));
process.env.CODEY_DADOS = DADOS;
// O Git dos testes lê uma configuração global vazia e separada: nada do computador entra e nada nele muda.
const GLOBAL = join(DADOS, "gitconfig-global");
writeFileSync(GLOBAL, "");
process.env.GIT_CONFIG_GLOBAL = GLOBAL;
process.env.GIT_CONFIG_NOSYSTEM = "1";
const { avaliarPasta, lerAluno, salvarAluno, anotarCriada, foiCriada, pastaSugerida } = await import("./aluno.js");
const { acharGit, usarGit, prepararRepositorio, conferirGit } = await import("./git.js");

test("boas-vindas: cada passo fica guardado e um arquivo estragado não trava", () => {
  assert.deepEqual(lerAluno(), {});
  salvarAluno({ passo: 2, gitAdiado: true, concluidas: "sim", nome: "  Ana  ", email: "sem-arroba" });
  assert.deepEqual(lerAluno(), { passo: 2, gitAdiado: true, nome: "Ana" });
  salvarAluno({ passo: 99 });
  assert.equal(lerAluno().passo, 2);
  anotarCriada(join(DADOS, "p"));
  assert.equal(foiCriada(join(DADOS, "P")), true);
  writeFileSync(join(DADOS, "config", "aluno.json"), "{quebrado");
  assert.deepEqual(lerAluno(), {});
  assert.equal(pastaSugerida({ USERPROFILE: "C:\\Users\\ana" }), join("C:\\Users\\ana", "ProjetosCodey"));
});

test("pasta dos projetos: valida, avisa do OneDrive e do disco, sem criar antes de confirmar", () => {
  const nova = join(DADOS, "meus", "projetos");
  const r = avaliarPasta(nova, false, {});
  assert.deepEqual([r.ok, r.existe, r.avisos], [true, false, []]);
  assert.equal(existsSync(join(DADOS, "meus")), false);
  assert.deepEqual([avaliarPasta(nova, true, {}).existe, existsSync(nova)], [true, true]);
  for (const ruim of ["", "relativa", "C:\\", 7]) assert.equal(avaliarPasta(ruim, false, {}).ok, false);
  const arquivo = join(DADOS, "arquivo.txt");
  writeFileSync(arquivo, "x");
  assert.match(avaliarPasta(join(arquivo, "dentro"), false, {}).erro!, /arquivo com esse nome/);
  assert.match(avaliarPasta(join(DADOS, "OneDrive - Escola", "x"), false, {}).avisos.join(), /OneDrive/);
  assert.match(avaliarPasta(join(DADOS, "nuvem", "x"), false, { OneDrive: join(DADOS, "nuvem") }).avisos.join(), /OneDrive/);
  const disco = (gb: number) => (() => ({ bavail: gb * 1024, bsize: 1024 * 1024 })) as never;
  assert.match(avaliarPasta(nova, false, {}, disco(2)).avisos.join(), /2 GB livres/);
  assert.match(avaliarPasta(nova, false, {}, disco(0.1)).erro!, /quase cheio/);
});

test("Git instalado com o app aberto: é achado fora do PATH e entra nele", () => {
  const raiz = join(DADOS, "Programas");
  const cmd = join(raiz, "Git", "cmd");
  assert.equal(acharGit({ PATH: "", ProgramFiles: raiz }), undefined);
  mkdirSync(cmd, { recursive: true });
  writeFileSync(join(cmd, "git.exe"), "");
  const env: NodeJS.ProcessEnv = { Path: "C:\\x", ProgramFiles: raiz };
  assert.equal(usarGit(env), join(cmd, "git.exe"));
  assert.equal(env.Path, `${cmd}${delimiter}C:\\x`);
  usarGit(env);
  assert.equal(env.Path, `${cmd}${delimiter}C:\\x`);
});

test("nome e e-mail vão só no repositório do projeto; a configuração global não muda", async () => {
  assert.deepEqual((await conferirGit()).global, { nome: undefined, email: undefined });
  const pasta = mkdtempSync(join(DADOS, "proj-"));
  const git = (...a: string[]) => execFileSync("git", a, { cwd: pasta, encoding: "utf8" }).trim();
  await prepararRepositorio(pasta, { nome: "Ana", email: "ana@exemplo.com" }, false);
  assert.equal(existsSync(join(pasta, ".git")), false); // pasta que o Codey não criou não vira repositório
  await prepararRepositorio(pasta, { nome: "Ana", email: "ana@exemplo.com" }, true);
  assert.deepEqual([git("config", "--local", "user.name"), git("config", "--local", "user.email"), git("branch", "--show-current")], ["Ana", "ana@exemplo.com", "main"]);
  await prepararRepositorio(pasta, { nome: "Outra", email: "o@exemplo.com" }, true);
  assert.equal(git("config", "--local", "user.name"), "Ana"); // o que já está no repositório fica
  assert.equal(readFileSync(GLOBAL, "utf8"), "");
});
