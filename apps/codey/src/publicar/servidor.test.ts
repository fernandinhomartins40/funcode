// O Codey de verdade, com a nuvem de mentira: do token colado ao site no ar, sem deixar o token em lugar nenhum.
import assert from "node:assert/strict";
import { execFile, spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { Entry } from "@napi-rs/keyring";
import { conteudo } from "../versoes/de-teste.js";
import { cloudflareFalsa, type CloudflareFalsa } from "./cloudflare-falsa.js";

const RAIZ = fileURLToPath(new URL("../../", import.meta.url));
const dados = mkdtempSync(join(tmpdir(), "publicar-"));
const COFRE = `funcode-teste-${randomBytes(6).toString("hex")}`;
const noCofre = () => new Entry(COFRE, "cloudflare").getPassword();
let codey: ChildProcess | undefined;
let nuvem: CloudflareFalsa | undefined;
let base = "";
let saida = "";
const portaLivre = () =>
  new Promise<number>((ok) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => ok(port));
    });
  });
const ate = async <T>(oQue: string, f: () => Promise<T | false | undefined | null>): Promise<T> => {
  for (const fim = Date.now() + 60_000; Date.now() < fim; await new Promise((r) => setTimeout(r, 60))) {
    const r = await f().catch(() => undefined);
    if (r) return r;
  }
  throw new Error(`não aconteceu: ${oQue}\n${saida.slice(-1500)}`);
};
after(async () => {
  if (codey && codey.exitCode === null) {
    const fim = new Promise((r) => codey!.once("exit", r));
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(codey.pid), "/T", "/F"], { stdio: "ignore" });
    codey.kill("SIGKILL");
    await fim;
  }
  await nuvem?.fechar();
  try {
    new Entry(COFRE, "cloudflare").deletePassword();
  } catch {}
  rmSync(dados, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
});

const pedir = async (rota: string, corpo?: unknown, cabecalhos: Record<string, string> = {}) => {
  const r = await fetch(`${base}/api${rota}`, corpo === undefined ? { headers: cabecalhos } : { method: "POST", headers: { "Content-Type": "application/json", Origin: base, ...cabecalhos }, body: JSON.stringify(corpo) });
  return { status: r.status, j: (await r.json().catch(() => ({}))) as any };
};

test("token colado, jogo no ar, link na fila do portal e sair: o token só existe no cofre", { timeout: 180_000 }, async () => {
  nuvem = await cloudflareFalsa();
  mkdirSync(join(dados, "config"), { recursive: true });
  mkdirSync(join(dados, "conta"));
  writeFileSync(join(dados, "conta", ".credentials.json"), "{}");
  writeFileSync(join(dados, "config", "perfis.json"), JSON.stringify([{ id: "c1", nome: "Falsa", pasta: join(dados, "conta"), provedor: "claude" }]));
  writeFileSync(join(dados, "config", "projetos.json"), "[]");
  writeFileSync(join(dados, "config", "aluno.json"), JSON.stringify({ nome: "Aluno", email: "aluno@exemplo.com", concluidas: true, pasta: join(dados, "ProjetosCodey") }));
  const [porta, morta] = [await portaLivre(), await portaLivre()];
  base = `http://127.0.0.1:${porta}`;
  codey = spawn(process.execPath, ["--import", "tsx", "src/servidor.ts"], {
    cwd: RAIZ,
    env: {
      ...process.env, CODEY_DADOS: dados, CODEY_PORTA: String(porta), CODEY_TESTE_PORTAL: `http://127.0.0.1:${morta}`, CODEY_TESTE_PONTE: `ws://127.0.0.1:${morta}`, CODEY_TESTE_COFRE: COFRE,
      CODEY_TESTE_CLOUDFLARE: nuvem.url, CODEY_CLOUDFLARE_CLIENT_ID: "cliente-de-teste", CODEY_CLOUDFLARE_ESCOPOS: "pages.write", CLAUDE_EXECUTAVEL: fileURLToPath(new URL("../ensino/claude-falso.mjs", import.meta.url)), USERPROFILE: dados, HOME: dados,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (const x of [codey.stdout!, codey.stderr!]) x.on("data", (d) => (saida += d));
  await ate("abrir o Codey", () => fetch(`${base}/api/missoes`).then((r) => r.ok));
  const respostas: unknown[] = [];
  const ok = async (rota: string, corpo?: unknown) => {
    const r = await pedir(rota, corpo);
    assert.equal(r.status, 200, `${rota}: ${JSON.stringify(r.j)}`);
    respostas.push(r.j);
    return r.j;
  };

  // Outro site no navegador não cola token, não publica e nem lê a conta.
  for (const cabecalhos of [{ Origin: "https://mal.example" }, { "Sec-Fetch-Site": "cross-site" }] as Record<string, string>[]) assert.equal((await pedir("/cloudflare/token", { token: nuvem.token }, cabecalhos)).status, 403);
  assert.equal((await pedir("/cloudflare", undefined, { "Sec-Fetch-Site": "cross-site" })).status, 403);

  // O retorno do login pelo site vem de fora, de propósito: sem o estado sorteado não vale, e nada é repetido na página.
  const volta = await fetch(`${base}/cloudflare/volta?code=${"x".repeat(20)}&state=<script>`, { headers: { "Sec-Fetch-Site": "cross-site" } });
  const pagina = await volta.text();
  assert.ok(volta.status === 200 && /Não deu certo/.test(pagina) && !/<script|xxxx/.test(pagina));
  const autorizar = (await ok("/cloudflare/site", {})).autorizar;
  const deLa = new URL((await fetch(autorizar, { redirect: "manual" })).headers.get("location")!);
  assert.match(await (await fetch(deLa, { headers: { "Sec-Fetch-Site": "cross-site" } })).text(), /Pronto/);
  assert.equal((await ok("/cloudflare")).fase, "dentro");
  await ok("/cloudflare/sair", {});
  assert.equal(noCofre(), null);

  assert.equal((await ok("/cloudflare/token", { token: nuvem.token })).fase, "dentro");
  assert.ok(noCofre()!.includes(nuvem.token));
  const { projetoId: p } = await ok("/missoes/comecar", { missao: "s01-m1", nome: "meu jogo", provedor: "claude" });
  const pasta = join(dados, "ProjetosCodey", "meu-jogo");
  assert.equal((await ok(`/projetos/${p}/publicar`)).problema.tipo, "sem-pagina");
  writeFileSync(join(pasta, "index.html"), "<!doctype html><title>Oi</title>");
  const { site } = await ok(`/projetos/${p}/publicar`);
  await ok(`/projetos/${p}/publicar`, { marca: site.marca, nome: "meu-jogo", confirmo: true });
  await ate("publicar", async () => (await ok(`/projetos/${p}/publicar/andamento`)).fase === "pronto");
  const e = await ok(`/projetos/${p}/publicar`);
  assert.deepEqual([e.publicado.endereco, e.publicado.esperando], ["https://meu-jogo.pages.dev", false]);
  assert.deepEqual(JSON.parse(readFileSync(join(dados, "data", "publicados.json"), "utf8")).map((x: any) => [x.tipo, x.endereco]), [["projeto-publicado", "https://meu-jogo.pages.dev"]]);
  await ok(`/projetos/${p}/publicar/tirar`, { nome: "meu-jogo" });
  assert.deepEqual(JSON.parse(readFileSync(join(dados, "data", "publicados.json"), "utf8")).map((x: any) => x.endereco), [null], "só a última notícia fica na fila");

  // Já estava no ar e no GitHub antes da primeira missão: o portal recebe os links quando ela começa.
  const { projetoId: q } = await ok("/modelos/comecar", { modelo: "pagina", nome: "antes da missao", provedor: "claude" });
  const outra = join(dados, "ProjetosCodey", "antes-da-missao");
  const naFila = (qual: string) => (JSON.parse(readFileSync(join(dados, "data", qual), "utf8")) as any[]).filter((x) => x.projeto === "antes da missao").map((x) => x.endereco ?? x.github);
  await promisify(execFile)("git", ["-C", outra, "remote", "add", "origin", "https://github.com/aluno-teste/antes.git"]);
  const daOutra = (await ok(`/projetos/${q}/publicar`)).site;
  await ok(`/projetos/${q}/publicar`, { marca: daOutra.marca, nome: "antes-da-missao", confirmo: true });
  await ate("publicar o outro", async () => (await ok(`/projetos/${q}/publicar/andamento`)).fase === "pronto");
  assert.deepEqual(naFila("publicados.json"), []);
  await ok("/missoes/comecar", { missao: "s01-m1", projetoId: q });
  await ate("os links na fila", async () => naFila("publicados.json").length && naFila("repositorios.json").length);
  assert.deepEqual([naFila("publicados.json"), naFila("repositorios.json")], [["https://antes-da-missao.pages.dev"], ["https://github.com/aluno-teste/antes"]]);

  // Sem travar este processo: parado, ele não veria o servidor fechar a conexão ociosa, e o pedido seguinte cairia.
  const linhaDeComando = process.platform === "win32" ? (await promisify(execFile)("powershell.exe", ["-NoProfile", "-Command", `(Get-CimInstance Win32_Process -Filter 'ProcessId=${codey.pid} or ParentProcessId=${codey.pid}').CommandLine`], { encoding: "utf8" })).stdout : "";
  for (const [onde, x] of [["arquivos", Object.values(conteudo(dados)).join("\n")], ["log", saida], ["respostas", JSON.stringify(respostas)], ["processo", linhaDeComando]] as const) {
    assert.ok(!x.includes(nuvem.token), `token em ${onde}`);
    assert.ok(!/cfoat_|cfort_|TEXTO-CRU/.test(x), `resposta da Cloudflare em ${onde}`);
  }
  await ok("/cloudflare/sair", {});
  assert.equal(noCofre(), null);
});
