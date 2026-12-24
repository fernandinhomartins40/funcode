// A Oficina de ponta a ponta no Codey de verdade: servidor, modelo, Painel, prévia e uma IA de mentira que reescreve o
// ajustes.js. O controle muda a linha, a linha muda o controle, e nada se perde no meio.
import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";
import type { EstadoOficina } from "./tipos.js";

const RAIZ = fileURLToPath(new URL("../../", import.meta.url));
const dados = mkdtempSync(join(tmpdir(), "oficina-"));
let codey: ChildProcess | undefined;
let base = "";
let saida = "";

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
after(async () => {
  if (codey && codey.exitCode === null && !codey.signalCode) {
    const fim = new Promise((r) => codey!.once("exit", r));
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(codey.pid), "/T", "/F"], { stdio: "ignore" });
    codey.kill("SIGKILL");
    await fim;
  }
  rmSync(dados, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
});

const pedir = async (rota: string, corpo?: unknown, cabecalhos: Record<string, string> = {}) => {
  const r = await fetch(`${base}/api${rota}`, corpo === undefined ? { headers: cabecalhos } : { method: "POST", headers: { "Content-Type": "application/json", Origin: base, ...cabecalhos }, body: JSON.stringify(corpo) });
  return { status: r.status, h: r.headers, j: (await r.json().catch(() => ({}))) as any };
};
const ok = async (rota: string, corpo?: unknown) => {
  const r = await pedir(rota, corpo);
  assert.equal(r.status, 200, `${rota}: ${JSON.stringify(r.j)}`);
  return r.j;
};

test("modelo, Painel, prévia e IA: o controle e a linha andam juntos", { timeout: 300_000 }, async () => {
  mkdirSync(join(dados, "config"), { recursive: true });
  mkdirSync(join(dados, "conta"));
  writeFileSync(join(dados, "conta", ".credentials.json"), "{}"); // conta de mentira: só a existência do arquivo é vista
  writeFileSync(join(dados, "config", "perfis.json"), JSON.stringify([{ id: "c1", nome: "Falsa", pasta: join(dados, "conta"), provedor: "claude" }]));
  writeFileSync(join(dados, "config", "projetos.json"), "[]");
  writeFileSync(join(dados, "config", "aluno.json"), JSON.stringify({ nome: "Aluno", email: "aluno@exemplo.com", concluidas: true, pasta: join(dados, "ProjetosCodey") }));
  const [porta, morta] = [await portaLivre(), await portaLivre()];
  base = `http://127.0.0.1:${porta}`;
  codey = spawn(process.execPath, ["--import", "tsx", "src/servidor.ts"], {
    cwd: RAIZ,
    env: {
      ...process.env,
      CODEY_DADOS: dados,
      CODEY_PORTA: String(porta),
      CODEY_TESTE_PORTAL: `http://127.0.0.1:${morta}`,
      CODEY_TESTE_PONTE: `ws://127.0.0.1:${morta}`,
      CODEY_TESTE_COFRE: `funcode-teste-${randomBytes(6).toString("hex")}`,
      CLAUDE_EXECUTAVEL: fileURLToPath(new URL("claude-falso.mjs", import.meta.url)),
      USERPROFILE: dados,
      HOME: dados,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (const x of [codey.stdout!, codey.stderr!]) x.on("data", (d) => (saida += d));
  await esperar("abrir o Codey", () => fetch(`${base}/api/missoes`).then((r) => r.ok));

  const { projetoId: p } = await ok("/modelos/comecar", { modelo: "jogo-nave", nome: "meu jogo", provedor: "claude" });
  const arquivo = join(dados, "ProjetosCodey", "meu-jogo", "ajustes.js");
  const ler = () => readFileSync(arquivo, "utf8");
  const oficina = async () => (await ok(`/projetos/${p}/oficina`)) as EstadoOficina;
  const controle = async (chave: string) => (await oficina()).painel.controles.find((c) => c.chave === chave)!;
  const inicio = await oficina();
  assert.deepEqual([inicio.temPagina, inicio.painel.painel, inicio.painel.ajustes, inicio.painel.controles.length], [true, "ok", "ok", 8]);
  assert.ok(inicio.painel.controles.every((c) => !c.problema && !c.travado));

  // A prévia abre em outra origem e o painel do Codey só deixa o iframe ir para ela.
  const previa = new URL(inicio.previa!);
  assert.equal(previa.hostname, "127.0.0.1");
  assert.notEqual(previa.port, String(porta));
  assert.equal((await fetch(inicio.previa!)).status, 200);
  assert.equal((await fetch(`${inicio.previa}figuras/nave.webp`)).status, 200);
  assert.match((await fetch(`${base}/`)).headers.get("content-security-policy")!, new RegExp(`frame-src ${previa.origin}(;|$)`));
  // O código do projeto não alcança as rotas do Codey: nem escrevendo, nem lendo como outro site, nem por WebSocket.
  for (const origem of ["null", previa.origin]) {
    assert.equal((await pedir(`/projetos/${p}/painel`, { chave: "vidas", valor: 1 }, { Origin: origem })).status, 403, origem);
    await assert.rejects(new Promise((abriu, falhou) => {
      const ws = new WebSocket(`ws://127.0.0.1:${porta}/ws`, { origin: origem });
      ws.on("open", () => (ws.close(), abriu(true)));
      ws.on("error", falhou);
    }), origem);
  }
  for (const site of ["cross-site", "same-site"]) assert.equal((await pedir("/estado", undefined, { "sec-fetch-site": site })).status, 403, site);
  assert.equal((await pedir("/estado")).h.get("access-control-allow-origin"), null);

  // Controle -> linha: só ela muda.
  const antes = ler();
  await ok(`/projetos/${p}/painel`, { chave: "velocidade", valor: 200 });
  assert.equal(ler(), antes.replace("const velocidade = 160;", "const velocidade = 200;"));
  assert.match((await controle("velocidade")).codigo!, /const velocidade = 200;/);

  // A IA reescreve: outra ordem, comentários, aspas simples e outro valor. O controle acompanha a linha.
  const falar = (texto: string) => ok(`/projetos/${p}/agentes/claude/mensagem`, { texto });
  const parado = () => esperar("a IA terminar", async () => (await pedir("/estado")).j.projetos.find((x: any) => x.id === p)?.status === "pronto");
  await falar("reorganize os ajustes");
  await esperar("o controle acompanhar a IA", async () => (await controle("velocidade")).valor === 250);
  assert.ok((await oficina()).painel.controles.every((c) => !c.problema && !c.travado));
  await parado();
  const daIa = ler();
  assert.match(daIa, /'branca'/);
  await ok(`/projetos/${p}/painel`, { chave: "corDoRastro", valor: "#6339f5" });
  assert.equal(ler(), daIa.replace("'#c9fa45'", '"#6339f5"'), "tudo o que a IA fez continua lá");

  // Outro editor muda a linha: o controle move e a prévia sabe que mudou.
  const versao = (await oficina()).versao;
  writeFileSync(arquivo, ler().replace("const vidas = 3;", "const vidas = 5;"));
  assert.equal((await controle("vidas")).valor, 5);
  assert.notEqual((await oficina()).versao, versao);

  // Edição na tela sobre um arquivo que já mudou: não grava por cima.
  const aberto = await ok(`/projetos/${p}/arquivo?caminho=ajustes.js`);
  writeFileSync(arquivo, `${ler()}// escrito depois\n`);
  const agora = ler();
  assert.deepEqual(await ok(`/projetos/${p}/ajustes`, { texto: "const vidas = 1;\n", marca: aberto.marca }), { mudouAntes: true });
  assert.equal(ler(), agora);
  assert.equal((await pedir(`/projetos/${p}/arquivo?caminho=../../config/perfis.json`)).status, 400);

  // Renomeada pela IA: o controle diz o que houve e nada é apagado.
  await falar("renomeie a velocidade nos ajustes");
  await esperar("o controle travar", async () => (await controle("velocidade")).travado);
  await parado();
  assert.match((await controle("velocidade")).problema!, /Não achei velocidade/);
  const renomeado = ler();
  assert.equal((await pedir(`/projetos/${p}/painel`, { chave: "velocidade", valor: 90 })).status, 400);
  assert.equal(ler(), renomeado);

  // Erro de escrita.
  await falar("quebre os ajustes");
  await esperar("o erro aparecer", async () => (await oficina()).painel.ajustes === "erro");
  const quebrado = ler();
  assert.equal((await pedir(`/projetos/${p}/painel`, { chave: "vidas", valor: 2 })).status, 400);
  assert.equal(ler(), quebrado);
});
