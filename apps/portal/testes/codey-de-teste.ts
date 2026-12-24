// O Codey de verdade ligado a portal e ponte de verdade, com banco descartável e IA de mentira. Tudo neste computador.
// O Codey é instalado à parte (npm) e usa o cofre do Windows: sem os dois, os testes que dependem dele pulam.
import { spawn, type ChildProcess } from "node:child_process";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import { expect } from "vitest";
import { acoesPublicadas, chamarAcao, navegadorDe, portaLivre, subirAmbiente, subirPonte } from "./ambiente";

const codeyDir = fileURLToPath(new URL("../../codey/", import.meta.url));
export const temCodey = process.platform === "win32" && existsSync(path.join(codeyDir, "node_modules/tsx")) && existsSync(path.join(codeyDir, "node_modules/@napi-rs/keyring"));
export const { WebSocket } = createRequire(new URL("../../ponte/package.json", import.meta.url))("ws");
export const SENHA = "senha-de-teste-123";
export const TELA = "/app/perfil/aparelhos";
export const poll = (f: () => unknown, ms = 20_000) => expect.poll(f, { timeout: ms, interval: 50 });

export async function prepararCodey(
  extra: (amb: { nodeOptions: string }) => Record<string, string> = () => ({}),
  // O endereço do portal que o Codey usa: um teste põe um repasse no meio para tirar a "internet" dele.
  doCodey: (portal: string) => Promise<string> = async (u) => u,
) {
  const COFRE = `funcode-teste-${randomBytes(6).toString("hex")}`;
  const dados = mkdtempSync(path.join(tmpdir(), "codey-ponta-"));
  const pastaDoProjeto = path.join(dados, "projeto");
  const log = path.join(dados, "claude.jsonl");
  const par = generateKeyPairSync("ed25519");
  for (const p of [pastaDoProjeto, path.join(dados, "config"), path.join(dados, "conta")]) mkdirSync(p, { recursive: true });
  writeFileSync(path.join(pastaDoProjeto, ".env"), "SEGREDO=nao-pode-sair-daqui");
  writeFileSync(path.join(pastaDoProjeto, "package.json"), JSON.stringify({ scripts: { test: "vitest run", build: "vite build", dev: "vite", lint: "eslint ." } }));
  writeFileSync(path.join(dados, "config/perfis.json"), JSON.stringify([{ id: "c1", nome: "Falsa", pasta: path.join(dados, "conta"), provedor: "claude" }]));
  writeFileSync(path.join(dados, "config/projetos.json"), JSON.stringify([{ id: "nave", nome: "Nave", pasta: pastaDoProjeto, prioridade: 1, agentes: [{ provedor: "claude", perfil: "c1" }] }]));

  const portaDaPonte = await portaLivre();
  const semRede = `--import=${new URL("sem-rede.mjs", import.meta.url).href}`;
  const amb = await subirAmbiente({ PONTE_URL: `ws://127.0.0.1:${portaDaPonte}`, PASSE_CHAVE_PRIVADA: par.privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"), ...extra({ nodeOptions: semRede }) });
  const banco = new PrismaClient({ datasourceUrl: amb.env.DATABASE_URL });
  let ponte = await subirPonte(amb, banco, portaDaPonte);
  const portalDoCodey = await doCodey(amb.url);

  let codey: ChildProcess | undefined;
  let saida = "";
  let base = "";
  const vistos = () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
  const local = async (rota: string, corpo?: unknown) => {
    const r = await fetch(`${base}/api${rota}`, corpo === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify(corpo) });
    return r.json();
  };
  async function abrirCodey() {
    const porta = await portaLivre();
    base = `http://127.0.0.1:${porta}`;
    codey = spawn(process.execPath, [path.join(codeyDir, "node_modules/tsx/dist/cli.mjs"), "src/servidor.ts"], {
      cwd: codeyDir,
      env: {
        ...process.env,
        NODE_OPTIONS: semRede,
        CODEY_DADOS: dados,
        CODEY_PORTA: String(porta),
        CODEY_TESTE_PORTAL: portalDoCodey,
        CODEY_TESTE_PONTE: amb.env.PONTE_URL,
        CODEY_TESTE_COFRE: COFRE,
        CODEY_TESTE_PASSE: par.publicKey.export({ type: "spki", format: "der" }).toString("base64"),
        CLAUDE_EXECUTAVEL: fileURLToPath(new URL("claude-falso.mjs", import.meta.url)),
        CLAUDE_FALSO_LOG: log,
        USERPROFILE: dados,
        HOME: dados,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    codey.stdout!.on("data", (d) => (saida += d));
    codey.stderr!.on("data", (d) => (saida += d));
    await poll(() => local("/portal").then((e) => e.fase, () => "")).toBeTruthy();
    // A janela do Codey com o projeto aberto.
    const janela = new WebSocket(`${base.replace("http", "ws")}/ws-voz`, { origin: base });
    janela.on("error", () => {});
    await new Promise((r) => janela.once("open", r));
    janela.send(JSON.stringify({ tipo: "projetoNaTela", projetoId: "nave" }));
  }
  const fecharCodey = async () => {
    if (!codey || codey.exitCode !== null) return;
    const fim = new Promise((r) => codey!.once("exit", r));
    // O tsx abre um segundo processo: encerra só esta árvore, pelo PID que este teste abriu.
    spawn("taskkill", ["/PID", String(codey.pid), "/T", "/F"], { stdio: "ignore" });
    await fim;
  };

  /** Cria a conta, entra e libera o curso. */
  async function aluno(nome: string, email: string) {
    const n = navegadorDe(amb.url, email);
    await n.json("/api/cadastro", { nome, email, senha: SENHA, confirmarSenha: SENHA, maior: true });
    expect(await n.entrar(email, SENHA)).toBe(true);
    const { id } = await banco.user.findUniqueOrThrow({ where: { email } });
    return { n, id };
  }
  async function parear(n: ReturnType<typeof navegadorDe>, nomePc = "PC da Ana") {
    const e = await local("/portal/conectar", { nomePc });
    expect(e.codigo).toMatch(/^[A-HJKMNP-Z]{8}$/);
    const acao = acoesPublicadas().find((a) => a.nome === "conectarComputador")!.id;
    expect(await (await chamarAcao(n, TELA, acao, { codigo: e.codigo, confirmado: "sim" })).text()).toContain("conectado");
    await poll(async () => (await local("/portal")).conexao).toBe("ligada");
  }

  return {
    amb,
    banco,
    dados,
    pastaDoProjeto,
    endereco: () => base,
    portaDaPonte,
    ponte: () => ponte,
    religarPonte: async () => void (ponte = await subirPonte(amb, banco, portaDaPonte)),
    saida: () => saida,
    vistos,
    local,
    abrirCodey,
    fecharCodey,
    aluno,
    parear,
    async limpar() {
      await fecharCodey();
      ponte.processo.kill();
      await banco.$disconnect();
      await amb.parar();
      // Apaga só o que este teste pôs no cofre, pelo nome sorteado nele.
      const { Entry } = createRequire(path.join(codeyDir, "package.json"))("@napi-rs/keyring");
      for (const nome of ["aparelho", "passe"]) {
        try {
          new Entry(COFRE, nome).deletePassword();
        } catch {
          // já não estava lá
        }
      }
      rmSync(dados, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
    },
  };
}
