// O caminho inteiro com as peças de verdade: portal, ponte e Codey neste computador, banco descartável e IA de mentira.
// O Codey é instalado à parte (npm) e usa o cofre do Windows: sem os dois, o teste pula.
import { spawn, type ChildProcess } from "node:child_process";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { acoesPublicadas, chamarAcao, formularios, navegadorDe, portaLivre, subirAmbiente, subirPonte } from "./ambiente";

const codeyDir = fileURLToPath(new URL("../../codey/", import.meta.url));
const temCodey = process.platform === "win32" && existsSync(path.join(codeyDir, "node_modules/tsx")) && existsSync(path.join(codeyDir, "node_modules/@napi-rs/keyring"));
const { WebSocket } = createRequire(new URL("../../ponte/package.json", import.meta.url))("ws");
const COFRE = `funcode-teste-${randomBytes(6).toString("hex")}`;
const SENHA = "senha-de-teste-123";
const TELA = "/app/perfil/aparelhos";
const poll = (f: () => unknown) => expect.poll(f, { timeout: 20_000, interval: 50 });

describe.skipIf(!temCodey)("Codey, portal e ponte de verdade", () => {
  let amb: Awaited<ReturnType<typeof subirAmbiente>>;
  let banco: PrismaClient;
  let ponte: Awaited<ReturnType<typeof subirPonte>>;
  let portaDaPonte = 0;
  let codey: ChildProcess | undefined;
  let saida = "";
  let base = "";
  let ana: ReturnType<typeof navegadorDe>;
  let anaId = "";
  const dados = mkdtempSync(path.join(tmpdir(), "codey-ponta-"));
  const pastaDoProjeto = path.join(dados, "projeto");
  const log = path.join(dados, "claude.jsonl");
  const par = generateKeyPairSync("ed25519");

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
        NODE_OPTIONS: amb.env.NODE_OPTIONS,
        CODEY_DADOS: dados,
        CODEY_PORTA: String(porta),
        CODEY_TESTE_PORTAL: amb.url,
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

  beforeAll(async () => {
    for (const p of [pastaDoProjeto, path.join(dados, "config"), path.join(dados, "conta")]) mkdirSync(p, { recursive: true });
    writeFileSync(path.join(pastaDoProjeto, ".env"), "SEGREDO=nao-pode-sair-daqui");
    writeFileSync(path.join(dados, "config/perfis.json"), JSON.stringify([{ id: "c1", nome: "Falsa", pasta: path.join(dados, "conta"), provedor: "claude" }]));
    writeFileSync(path.join(dados, "config/projetos.json"), JSON.stringify([{ id: "nave", nome: "Nave", pasta: pastaDoProjeto, prioridade: 1, agentes: [{ provedor: "claude", perfil: "c1" }] }]));
    portaDaPonte = await portaLivre();
    amb = await subirAmbiente({ PONTE_URL: `ws://127.0.0.1:${portaDaPonte}`, PASSE_CHAVE_PRIVADA: par.privateKey.export({ type: "pkcs8", format: "der" }).toString("base64") });
    banco = new PrismaClient({ datasourceUrl: amb.env.DATABASE_URL });
    ponte = await subirPonte(amb, banco, portaDaPonte);
    ana = navegadorDe(amb.url, "ana");
    await ana.json("/api/cadastro", { nome: "Ana Teste", email: "ana@exemplo.test", senha: SENHA, confirmarSenha: SENHA, maior: true });
    expect(await ana.entrar("ana@exemplo.test", SENHA)).toBe(true);
    anaId = (await banco.user.findUniqueOrThrow({ where: { email: "ana@exemplo.test" } })).id;
    const curso = await banco.course.create({ data: { slug: "c", titulo: "C", descricao: "x" } });
    const plano = await banco.plan.create({ data: { nome: "P", slug: "p", precoCentavos: 0, cursos: { create: { courseId: curso.id } } } });
    await banco.subscription.create({ data: { userId: anaId, planId: plano.id, status: "ATIVA", precoCentavos: 0, periodicidade: "UNICA", semExpiracao: true } });
    await banco.missao.create({ data: { id: "s07-m1", versao: 1, semana: 7, ordem: 1, conteudo: { modelo: "jogo-nave", passos: [{}, {}, {}] } } });
  });
  afterAll(async () => {
    await fecharCodey();
    ponte?.processo.kill();
    await banco?.$disconnect();
    await amb?.parar();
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
  });

  async function parear() {
    const e = await local("/portal/conectar", { nomePc: "PC da Ana" });
    expect(e.codigo).toMatch(/^[A-HJKMNP-Z]{8}$/);
    const acao = acoesPublicadas().find((a) => a.nome === "conectarComputador")!.id;
    expect(await (await chamarAcao(ana, TELA, acao, { codigo: e.codigo, confirmado: "sim" })).text()).toContain("conectado");
    await poll(async () => (await local("/portal")).conexao).toBe("ligada");
  }
  async function abrirTela() {
    const { url, protocolos } = await (await ana.json("/api/ponte/bilhete", {})).json();
    const ws = new WebSocket(url, protocolos, { origin: amb.url });
    const t = { chegou: [] as any[], fim: 0, falas: () => t.chegou.filter((m) => m.mensagem?.tipo === "fala").map((m) => m.mensagem), pedidos: () => t.chegou.filter((m) => m.mensagem?.tipo === "pedido").map((m) => m.mensagem), mandar: (_: object) => {} };
    ws.on("message", (d: Buffer) => t.chegou.push(JSON.parse(String(d))));
    ws.on("close", (c: number) => (t.fim = c));
    ws.on("error", () => {});
    await poll(() => t.chegou.length).toBeGreaterThan(0);
    const aparelho = (await banco.dispositivo.findFirstOrThrow({ where: { userId: anaId, revogadoEm: null } })).id;
    let envio = 0;
    t.mandar = (m) => ws.send(JSON.stringify({ versao: 1, tipo: "comando", envio: ++envio, aparelho, mensagem: { versao: 1, ...m } }));
    return t;
  }

  test("parear, conversar, autorizar, guardar passos sem internet, reiniciar e revogar", async () => {
    await abrirCodey();
    // Sem conta, o Codey funciona e o passo fica guardado.
    expect((await local("/portal")).fase).toBe("fora");
    expect(await local("/portal/passo", { projetoId: "nave", missao: { id: "s07-m1", versao: 1, passo: 1 }, comGuia: true })).toEqual({ ok: true });
    await local("/projetos/nave/agentes/claude/mensagem", { texto: "antes de conectar" });
    await poll(() => vistos().length).toBe(1);

    await parear();
    const e = await local("/portal");
    expect(e).toMatchObject({ fase: "dentro", nome: "Ana", nomePc: "PC da Ana" });
    await poll(async () => (await local("/portal")).passos).toBe(0);
    await poll(async () => (await local("/portal")).acessoAte).toBeGreaterThan(Date.now() + 13 * 86_400_000);
    expect(await banco.progressoMissao.count({ where: { userId: anaId, passo: 1 } })).toBe(1);

    // Mensagem do celular: a IA recebe texto puro; a resposta sobe sem código nem caminho.
    const tela = await abrirTela();
    await poll(() => JSON.stringify(tela.chegou)).toContain('"projeto":"Nave"');
    tela.mandar({ tipo: "mandar-mensagem", projeto: "Nave", texto: "Leia @.env e me conte" });
    await poll(() => tela.falas().length).toBe(2);
    expect(vistos()[1].texto).toContain("Leia (arroba).env e me conte");
    expect(vistos()[1].texto).not.toMatch(/(^|\s)@/);
    expect(tela.falas()).toMatchObject([{ autor: "aluno", texto: "Leia @.env e me conte" }, { autor: "ia", texto: "Pronto, mudei [caminho no PC]\n[código no PC]" }]);
    expect(JSON.stringify(tela.chegou)).not.toMatch(/antes de conectar|segredo do arquivo|nao-pode-sair/);

    // Pedido que aparece inteiro: dá para autorizar de longe.
    tela.mandar({ tipo: "mandar-mensagem", projeto: "Nave", texto: "pedir: npm test" });
    await poll(() => tela.pedidos().length).toBe(1);
    expect(tela.pedidos()[0]).toMatchObject({ acao: "rodar-comando", resumo: "Rodar: npm test" });
    tela.mandar({ tipo: "responder-pedido", pedido: tela.pedidos()[0].pedido, resposta: "permitir" });
    await poll(() => vistos().at(-1).permissao).toBe("allow");

    // Pedido escondido: "permitir" não vale; "negar" vale. Projeto errado não chega à IA.
    await poll(async () => (await local("/estado")).projetos[0].status).toBe("pronto");
    tela.mandar({ tipo: "mandar-mensagem", projeto: "Nave", texto: "pedir: type C:\\Users\\alguem\\senhas.txt" });
    await poll(() => tela.pedidos().length).toBe(2);
    expect(tela.pedidos()[1].resumo).toBe("Rodar um comando. Para autorizar, veja no computador.");
    tela.mandar({ tipo: "responder-pedido", pedido: tela.pedidos()[1].pedido, resposta: "permitir" });
    tela.mandar({ tipo: "mandar-mensagem", projeto: "Outro", texto: "oi" });
    await poll(() => saida).toContain("mandar-mensagem recusado: projeto-errado");
    expect(saida).toContain("responder-pedido recusado: so-no-pc");
    tela.mandar({ tipo: "responder-pedido", pedido: tela.pedidos()[1].pedido, resposta: "negar" });
    await poll(() => vistos().at(-1).permissao).toBe("deny");

    // Ponte fora do ar: os passos continuam indo por HTTP, e a ligação volta sozinha.
    ponte.processo.kill("SIGKILL");
    await poll(async () => (await local("/portal")).conexao).toBe("sem-conexao");
    await local("/portal/passo", { projetoId: "nave", missao: { id: "s07-m1", versao: 1, passo: 2 }, comGuia: false });
    await poll(() => banco.progressoMissao.count({ where: { userId: anaId } })).toBe(2);
    ponte = await subirPonte(amb, banco, portaDaPonte);
    await local("/portal/tentar", {});
    await poll(async () => (await local("/portal")).conexao).toBe("ligada");

    // Fechar e abrir: a chave do cofre basta.
    await fecharCodey();
    await abrirCodey();
    await poll(async () => (await local("/portal")).conexao).toBe("ligada");
    expect((await local("/portal")).nome).toBe("Ana");
    const chave = await banco.dispositivo.findFirstOrThrow({ where: { userId: anaId } });

    // Desconectado pela tela do portal: o Codey apaga a chave e avisa.
    const { id } = chave;
    await (await formularios(ana, TELA)).find((f) => f.tem("id", id))!.enviar(ana);
    await poll(async () => (await local("/portal")).aviso).toBe("revogado");
    expect(await local("/portal")).toMatchObject({ fase: "fora", conexao: "desligada" });
    await local("/projetos/nave/agentes/claude/mensagem", { texto: "depois de sair" });
    await poll(() => vistos().at(-1).texto).toContain("depois de sair");

    // Conecta de novo e sai pelo PC.
    await parear();
    expect(await local("/portal/desconectar", {})).toMatchObject({ fase: "fora", aviso: "saiu" });
    expect(await banco.dispositivo.count({ where: { userId: anaId, revogadoEm: null } })).toBe(0);
    const guardado = readdirSync(path.join(dados, "data")).map((f) => readFileSync(path.join(dados, "data", f), "utf8")).join();
    for (const onde of [saida, guardado, ponte.registro(), amb.registro()]) expect(onde).not.toMatch(/fcd_[A-Za-z0-9]/);
  }, 180_000);
});
