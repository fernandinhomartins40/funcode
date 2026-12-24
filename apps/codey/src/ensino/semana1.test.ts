// A semana 1 inteira no Codey de verdade: servidor, missões do instalador, disco, Git e cofre. Só a IA e o GitHub são de
// mentira. Quatro vezes: com guia e sem guia, com o Claude e com o Codex, ora salvando pela IA, ora pelo Histórico. No meio,
// o processo é encerrado à força e aberto de novo.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { cofreDoWindows } from "../portal/cofre.js";
import { githubFalso } from "../versoes/github-falso.js";
import type { EstadoMissoes } from "./tipos.js";

const RAIZ = fileURLToPath(new URL("../../", import.meta.url));
const dados = mkdtempSync(join(tmpdir(), "semana1-"));
const COFRE = `funcode-teste-${randomBytes(6).toString("hex")}`;
const github = await githubFalso(join(dados, "github"));
const la = (n: number) => join(dados, `github-${n}.git`);
const raiz = join(dados, "ProjetosCodey");
const json = (nome: string) => (existsSync(join(dados, "data", nome)) ? JSON.parse(readFileSync(join(dados, "data", nome), "utf8")) : undefined);

async function esperar<T>(oQue: string, f: () => T | Promise<T>, ms = 60_000): Promise<NonNullable<T>> {
  for (const fim = Date.now() + ms; Date.now() < fim; await new Promise((r) => setTimeout(r, 50))) {
    const r = await Promise.resolve().then(f).catch(() => undefined);
    if (r) return r;
  }
  throw new Error(`não aconteceu: ${oQue}\n${saida.slice(-3000)}`);
}
const portaLivre = () =>
  new Promise<number>((ok) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => ok(port));
    });
  });

let codey: ChildProcess | undefined;
let base = "";
let saida = "";
async function abrir(githubDeMentira: number): Promise<void> {
  const [porta, morta] = [await portaLivre(), await portaLivre()];
  base = `http://127.0.0.1:${porta}`;
  codey = spawn(process.execPath, ["--import", "tsx", "src/servidor.ts"], {
    cwd: RAIZ,
    env: {
      ...process.env,
      CODEY_DADOS: dados,
      CODEY_PORTA: String(porta),
      CODEY_TESTE_PORTAL: `http://127.0.0.1:${morta}`, // ninguém atende: como um PC sem internet
      CODEY_TESTE_PONTE: `ws://127.0.0.1:${morta}`,
      CODEY_TESTE_COFRE: COFRE, // só deste teste, apagado no fim
      CODEY_TESTE_GITHUB: github.url,
      CODEY_GITHUB_CLIENT_ID: "Iv23falso123",
      CODEY_GITHUB_SLUG: "codey-teste",
      CLAUDE_EXECUTAVEL: fileURLToPath(new URL("claude-falso.mjs", import.meta.url)),
      CODEX_EXECUTAVEL: fileURLToPath(new URL("codex-falso.mjs", import.meta.url)),
      CLAUDE_CONFIG_DIR: join(dados, "conta"), // a conta de verdade deste PC fica fora do alcance
      CODEX_HOME: join(dados, "conta-codex"),
      FALSO_GITHUB: pathToFileURL(la(githubDeMentira)).href,
      GIT_CONFIG_GLOBAL: join(dados, "gitconfig"),
      GIT_CONFIG_NOSYSTEM: "1",
      USERPROFILE: dados,
      HOME: dados,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (const x of [codey.stdout!, codey.stderr!]) x.on("data", (d) => (saida += d));
  await esperar("abrir o Codey", () => fetch(`${base}/api/missoes`).then((r) => r.ok));
}
/** Encerra à força a árvore que este teste abriu, pelo PID: como faltar energia. */
async function derrubar(): Promise<void> {
  if (!codey || codey.exitCode !== null || codey.signalCode) return;
  const fim = new Promise((r) => codey!.once("exit", r));
  // O taskkill devolve erro quando um filho acaba sozinho no meio; o que vale é o processo ter saído, conferido abaixo.
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(codey.pid), "/T", "/F"], { stdio: "ignore" });
  codey.kill("SIGKILL");
  await fim;
}
after(async () => {
  await derrubar();
  await github.fechar();
  if (process.platform === "win32") cofreDoWindows(COFRE).apagar("github");
  rmSync(dados, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
});

const pedir = async (rota: string, corpo?: unknown) => {
  // Depois de um trabalho que trava este processo, dá tempo de ver que o servidor fechou a conexão parada: sem isso, o pedido cairia.
  await new Promise((r) => setTimeout(r, 20));
  const r = await fetch(`${base}/api${rota}`, corpo === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify(corpo) });
  return { status: r.status, j: (await r.json()) as any };
};
const ok = async (rota: string, corpo: unknown) => {
  const r = await pedir(rota, corpo);
  assert.equal(r.status, 200, `${rota}: ${JSON.stringify(r.j)}`);
  return r.j;
};
const andamento = async (projetoId: string, missao: string) => ((await pedir("/missoes")).j.estado as EstadoMissoes).andamentos.find((a) => a.projetoId === projetoId && a.missao === missao);
const feitos = async (p: string, m: string) => (await andamento(p, m))?.feitos.join();
const respostas = async (p: string) => (await pedir(`/projetos/${p}/linha`)).j.entradas.filter((e: any) => e.tipo === "claude").length;
let antes = 0;
let ia: "claude" | "codex" = "claude";
let permitidos: string[] = []; // o que o aluno leu e permitiu, nesta volta da semana
const falar = async (p: string, texto: string) => {
  antes = await respostas(p);
  await ok(`/projetos/${p}/agentes/${ia}/mensagem`, { texto });
};
/** O projeto agora. Se a IA pediu licença, o aluno permite: o Codex pede antes de cada comando. */
async function olhar(p: string): Promise<any> {
  const projeto = (await pedir("/estado")).j.projetos.find((x: any) => x.id === p);
  for (const x of projeto.permissoes) {
    permitidos.push(x.resumo);
    await pedir(`/projetos/${p}/agentes/${ia}/permissao/${x.id}`, { permitir: true });
  }
  return projeto;
}
const parado = (p: string) => esperar("a IA terminar", async () => (await olhar(p)).status === "pronto" && (await respostas(p)) > antes);
const passos = (p: string, missao: string, quais: string) => esperar(`os passos ${quais}`, async () => (await olhar(p), await feitos(p, missao)) === quais);

/** A semana 1 num projeto novo, com o processo encerrado à força em três momentos. */
async function semana1(qual: typeof ia, guia: boolean, salvar: "pela IA" | "pelo Histórico", n: number): Promise<void> {
  [ia, permitidos] = [qual, []];
  await ok("/missoes/guia", { ligado: guia });
  const { projetoId: p } = await ok("/missoes/comecar", { missao: "s01-m1", nome: "minha pagina", provedor: ia });
  assert.deepEqual((await olhar(p)).agentes.map((a: any) => a.provedor), [ia], "a IA que o aluno escolheu, e só ela");
  const pasta = join(raiz, n === 1 ? "minha-pagina" : `minha-pagina-${n}`);
  assert.ok(existsSync(pasta), "projeto novo, sem mexer no outro");
  assert.equal(await feitos(p, "s01-m1"), "", "criar não fecha: falta abrir");
  await ok("/missoes/abriu", { projetoId: p, onde: "projeto" });
  assert.equal(await feitos(p, "s01-m1"), "0");

  await falar(p, "O quê: uma página sobre plantas, no arquivo index.html. Antes de criar qualquer arquivo, me mostre o plano em poucas linhas e espere a minha resposta.");
  await parado(p);
  assert.equal(await feitos(p, "s01-m1"), "0", "o plano ainda não é a página");
  assert.equal((await pedir("/missoes/marcou", { projetoId: p, missao: "s01-m1", passo: 2 })).status, 400, "clicar não fecha");

  // Cai com a IA trabalhando; a página fica pronta com o Codey fechado (o aluno salvou à mão). Ao voltar, o passo fecha.
  await falar(p, "demore bastante");
  await derrubar();
  writeFileSync(join(pasta, "index.html"), "<h1>Minhas plantas</h1>");
  await abrir(n);
  assert.equal(((await pedir("/missoes")).j.estado as EstadoMissoes).guia, guia);
  await esperar("o passo da página", async () => (await feitos(p, "s01-m1")) === "0,1");
  // Cai logo depois de marcar: a resposta chegou, então já está no disco.
  await ok("/missoes/marcou", { projetoId: p, missao: "s01-m1", passo: 3 });
  await derrubar();
  await abrir(n);
  assert.equal(await feitos(p, "s01-m1"), "0,1,2");
  await ok("/missoes/marcou", { projetoId: p, missao: "s01-m1", passo: 4 });
  assert.equal((await andamento(p, "s01-m1"))!.terminou, true);

  // Missão 2, no mesmo projeto.
  await (salvar === "pela IA" ? pelaIa(p, pasta, n) : peloHistorico(p, pasta, n));
  assert.deepEqual([(await andamento(p, "s01-m2"))!.terminou, (await andamento(p, "s01-m1"))!.feitos], [true, [0, 1, 2, 3]]);
}

/** Sem entrar no GitHub pelo Codey: a IA salva e envia, e o motor vê pelo registro do Git. */
async function pelaIa(p: string, pasta: string, n: number): Promise<void> {
  execFileSync("git", ["init", "--bare", "-q", la(n)], { windowsHide: true });
  await ok("/missoes/comecar", { missao: "s01-m2", projetoId: p });
  await ok("/missoes/marcou", { projetoId: p, missao: "s01-m2", passo: 1 });
  await falar(p, `Salve uma versão deste projeto no Git com a frase Cria a primeira página. Depois ligue o projeto ao repositório https://github.com/exemplo/pagina-${n}.git e envie.`);
  await passos(p, "s01-m2", "0,1");
  await parado(p);
  await derrubar();
  await abrir(n);
  assert.equal(await feitos(p, "s01-m2"), "0,1", "o mesmo envio não conta duas vezes");
  // A página agora é a que a IA fez: muda a cor e envia.
  await falar(p, "pode fazer");
  await parado(p);
  await falar(p, "Mude para a cor blue e faça um commit com push.");
  await passos(p, "s01-m2", "0,1,2");
  await parado(p);
  await falar(p, "Mude para a cor teal e faça um commit com push.");
  await passos(p, "s01-m2", "0,1,2,3");
  await parado(p);
  writeFileSync(join(pasta, "index.html"), "quebrei");
  await falar(p, "Volte o arquivo index.html para como está no último commit.");
  await parado(p);
  assert.match(readFileSync(join(pasta, "index.html"), "utf8"), /<h1>Minhas plantas/);
  await ok("/missoes/marcou", { projetoId: p, missao: "s01-m2", passo: 5 });
  // O Codex pede cada comando; mudar um arquivo do projeto não vira pedido.
  assert.deepEqual([permitidos.filter((x) => /^git push/.test(x)).length, permitidos.some((x) => !/^git /.test(x))], [ia === "codex" ? 3 : 0, false]);
}

/** Pela tela: entra por código, cria o repositório, salva, envia e volta. */
async function peloHistorico(p: string, pasta: string, n: number): Promise<void> {
  const estado = async () => (await pedir(`/projetos/${p}/versoes`)).j;
  const salvar = async (frase: string) => ok(`/projetos/${p}/versoes/salvar`, { frase, marca: (await estado()).resumo.marca });
  const mudar = (de: RegExp, para: string) => writeFileSync(join(pasta, "index.html"), readFileSync(join(pasta, "index.html"), "utf8").replace(de, para));
  await ok("/missoes/comecar", { missao: "s01-m2", projetoId: p });
  assert.equal((await ok("/github/entrar", {})).codigo, "WDJB-MJHT");
  await esperar("entrar no GitHub", async () => (await pedir("/github")).j.autorizado, 20_000);
  await ok(`/projetos/${p}/github/criar`, { nome: `minha-pagina-${n}` });
  await ok("/missoes/marcou", { projetoId: p, missao: "s01-m2", passo: 1 });
  await salvar("Cria a primeira página");
  assert.equal(await feitos(p, "s01-m2"), "0", "salvo só no PC ainda não fecha");
  assert.equal((await ok(`/projetos/${p}/versoes/enviar`, {})).situacao, "enviado");
  assert.equal(await feitos(p, "s01-m2"), "0,1");
  await derrubar();
  await abrir(n);
  await ok(`/projetos/${p}/versoes/enviar`, {});
  await ok("/missoes/abriu", { projetoId: p, onde: "historico" });
  await new Promise((r) => setTimeout(r, 2500)); // a ronda do motor lê o registro do Git
  assert.equal(await feitos(p, "s01-m2"), "0,1", "o mesmo envio não conta duas vezes, nem pelos dois caminhos");
  // Duas mudanças salvas sem internet, enviadas juntas: cada versão fecha o passo dela.
  github.fora = true;
  mudar(/<h1>/, "<h1 style='color: blue'>");
  await salvar("Muda a cor do título");
  assert.equal((await ok(`/projetos/${p}/versoes/enviar`, {})).situacao, "sem-internet");
  mudar(/Minhas/, "Nossas");
  await salvar("Muda o título");
  github.fora = false;
  assert.deepEqual(await ok(`/projetos/${p}/versoes/enviar`, {}), { situacao: "enviado", versoes: 2 });
  assert.equal(await feitos(p, "s01-m2"), "0,1,2,3");
  const boa = readFileSync(join(pasta, "index.html"), "utf8");
  // Com a IA mexendo, nada muda por aqui.
  await falar(p, "demore bastante");
  assert.equal((await pedir(`/projetos/${p}/versoes/voltar`, { versao: (await estado()).versoes[0].id })).status, 409);
  await derrubar();
  await abrir(n);
  writeFileSync(join(pasta, "index.html"), "quebrei");
  await ok(`/projetos/${p}/versoes/voltar`, { versao: (await estado()).versoes[0].id });
  assert.equal(readFileSync(join(pasta, "index.html"), "utf8"), boa);
  assert.equal((await estado()).guardados.length, 1);
  await ok("/missoes/marcou", { projetoId: p, missao: "s01-m2", passo: 5 });
  // O token não ficou em arquivo do Codey nem na saída dele, e sair o apaga.
  assert.ok(json("repositorios.json").some((x: any) => x.github === `https://github.com/aluno-teste/minha-pagina-${n}`));
  assert.ok(github.tokens.length >= 2);
  const arquivos = readdirSync(dados, { recursive: true, withFileTypes: true }).filter((x) => x.isFile()).map((x) => readFileSync(join(x.parentPath, x.name), "latin1"));
  for (const t of github.tokens) assert.ok(![saida, ...arquivos].some((x) => x.includes(t)));
  assert.equal((await ok("/github/sair", {})).aviso, "saiu");
  assert.ok(github.revogados.length >= 2);
}

const VOLTAS = [["claude", true, "pela IA"], ["claude", false, "pelo Histórico"], ["codex", true, "pelo Histórico"], ["codex", false, "pela IA"]] as const;

test("semana 1 de ponta a ponta, com guia e sem guia, com o Claude e com o Codex, com o app encerrado à força no meio", { timeout: 900_000 }, async () => {
  mkdirSync(join(dados, "config"), { recursive: true });
  for (const x of ["conta", "conta-codex"]) mkdirSync(join(dados, x));
  writeFileSync(join(dados, "gitconfig"), "[core]\n\tautocrlf = false\n");
  writeFileSync(join(dados, "conta", ".credentials.json"), "{}"); // conta de mentira: só a existência do arquivo é vista
  writeFileSync(join(dados, "conta-codex", "auth.json"), "{}");
  writeFileSync(join(dados, "config", "perfis.json"), JSON.stringify([{ id: "c1", nome: "Falsa", pasta: join(dados, "conta"), provedor: "claude" }, { id: "c2", nome: "Falsa", pasta: join(dados, "conta-codex"), provedor: "codex" }]));
  writeFileSync(join(dados, "config", "projetos.json"), "[]");
  writeFileSync(join(dados, "config", "aluno.json"), JSON.stringify({ nome: "Aluno", email: "aluno@exemplo.com", concluidas: true, pasta: raiz }));
  for (const [i, [qual, guia, salvar]] of VOLTAS.entries()) {
    await derrubar();
    await abrir(i + 1);
    await semana1(qual, guia, salvar, i + 1);
  }

  // Cada passo na fila do portal uma vez, com o nome do projeto e o jeito em que foi feito.
  const fila = json("passos.json").map((x: any) => `${x.projeto}|${x.missao.id}.${x.missao.passo}|${x.comGuia}`);
  const todos = (nome: string, guia: boolean) => ["s01-m1", "s01-m2"].flatMap((m) => (m === "s01-m1" ? [1, 2, 3, 4] : [1, 2, 3, 4, 5]).map((i) => `${nome}|${m}.${i}|${guia}`));
  assert.deepEqual(fila.sort(), VOLTAS.flatMap(([, guia], i) => todos(i ? `minha pagina ${i + 1}` : "minha pagina", guia)).sort());
  assert.deepEqual(Object.keys(json("missoes.json").fora), []);

  // Recusas da tela: missão que não existe, projeto que não existe, nome vazio e IA sem conta.
  for (const [rota, corpo, status] of [
    ["/missoes/comecar", { missao: "s09-m9", nome: "x", provedor: "claude" }, 400],
    ["/missoes/comecar", { missao: "s01-m1", projetoId: "nada" }, 404],
    ["/missoes/comecar", { missao: "s01-m1", nome: " ", provedor: "claude" }, 400],
    ["/missoes/comecar", { missao: "s01-m1", nome: "y", provedor: "antigravity" }, 400],
    ["/missoes/abriu", { projetoId: "minha-pagina", onde: "lugar" }, 400],
  ] as const) assert.equal((await pedir(rota, corpo)).status, status, JSON.stringify(corpo));
  assert.equal(readdirSync(raiz).length, VOLTAS.length, "pedido recusado não deixa pasta para trás");
});
