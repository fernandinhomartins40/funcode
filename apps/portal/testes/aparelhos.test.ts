// Conectar computador, revogar e o caminho inteiro: portal de verdade, ponte de verdade e o mesmo banco.
import type { ChildProcess } from "node:child_process";
import { createHash, generateKeyPairSync, randomBytes, verify } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { acoesPublicadas, chamarAcao, formularios, navegadorDe, portaLivre, subirAmbiente, subirPonte } from "./ambiente";

const ponteDir = fileURLToPath(new URL("../../ponte/", import.meta.url));
const { WebSocket } = createRequire(`${ponteDir}package.json`)("ws");
type Navegador = ReturnType<typeof navegadorDe>;
const SENHA = "senha-de-teste-123";
const TELA = "/app/perfil/aparelhos";
let amb: Awaited<ReturnType<typeof subirAmbiente>>;
let banco: PrismaClient;
let ponte: ChildProcess;
let ponteUrl = "";
let logPonte = () => "";
let senhaHash = "";
let serie = 0;
const chavesUsadas: string[] = [];
const parDoPasse = generateKeyPairSync("ed25519");

beforeAll(async () => {
  const porta = await portaLivre();
  ponteUrl = `ws://127.0.0.1:${porta}`;
  amb = await subirAmbiente({ PONTE_URL: ponteUrl, PASSE_CHAVE_PRIVADA: parDoPasse.privateKey.export({ type: "pkcs8", format: "der" }).toString("base64") });
  banco = new PrismaClient({ datasourceUrl: amb.env.DATABASE_URL });
  ({ processo: ponte, registro: logPonte } = await subirPonte(amb, banco, porta));
  await navegadorDe(amb.url, "molde").json("/api/cadastro", { nome: "Molde", email: "molde@exemplo.test", senha: SENHA, confirmarSenha: SENHA, maior: true });
  senhaHash = (await banco.user.findUniqueOrThrow({ where: { email: "molde@exemplo.test" } })).senhaHash;
});
afterAll(async () => {
  ponte?.kill();
  await banco?.$disconnect();
  await amb?.parar();
});

async function aluno(nome = "Aluno", ip?: string) {
  const u = await banco.user.create({ data: { nome: `${nome} ${++serie}`, email: `p${serie}@exemplo.test`, senhaHash } });
  const n = navegadorDe(amb.url, ip ?? `ip${serie}`);
  expect(await n.entrar(u.email, SENHA)).toBe(true);
  return Object.assign(n, { id: u.id, email: u.email });
}
/** O que o Codey fará na L2: criar a chave no PC e pedir o código. */
async function codey(nomePc = "PC da sala") {
  const chave = `fcd_${randomBytes(32).toString("base64url")}`;
  chavesUsadas.push(chave);
  const n = navegadorDe(amb.url, `codey${++serie}`);
  const r = await n.json("/api/codey/parear", { nomePc, chaveHash: createHash("sha256").update(chave).digest("hex") });
  expect(r.status).toBe(201);
  const cabecalhos = { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" };
  return {
    chave,
    codigo: (await r.json()).codigo as string,
    situacao: async () => (await n.pedir("/api/codey/parear", { headers: cabecalhos })).json(),
    pedir: (caminho: string, init: RequestInit = {}) => n.pedir(caminho, { ...init, headers: cabecalhos }),
  };
}
const acao = (nome: string) => acoesPublicadas().find((a) => a.nome === nome)!.id;
const digitar = async (n: Navegador, codigo: string, confirmado = true) => (await chamarAcao(n, TELA, acao("conectarComputador"), { codigo, ...(confirmado && { confirmado: "sim" }) })).text();
const ERRADO = "Código errado ou vencido";

/** Um socket que guarda o que chega. */
function ligar(caminho: string, protocolos: string[], opcoes: object) {
  const ws = new WebSocket(ponteUrl + caminho, protocolos, opcoes);
  const estado = { ws, chegou: [] as any[], fim: 0, recusa: 0 };
  ws.on("message", (d: Buffer) => estado.chegou.push(JSON.parse(String(d))));
  ws.on("close", (c: number) => (estado.fim = c));
  ws.on("error", () => {});
  ws.on("unexpected-response", (req: { destroy(): void }, r: { statusCode: number }) => ((estado.recusa = r.statusCode), req.destroy()));
  return estado;
}
async function abrirCodey(chave: string) {
  const c = ligar("/codey", [], { headers: { Authorization: `Bearer ${chave}` } });
  await expect.poll(() => c.ws.readyState).toBe(1);
  return c;
}
async function abrirTela(n: Navegador) {
  const r = await n.json("/api/ponte/bilhete", {});
  expect(r.status).toBe(200);
  const { url, protocolos } = await r.json();
  expect(url).toBe(`${ponteUrl}/tela`);
  const t = ligar("/tela", protocolos, { origin: amb.url });
  await expect.poll(() => t.chegou.length).toBeGreaterThan(0);
  return t;
}

describe("código de 8 letras", () => {
  test("mostra o computador, conecta só depois de confirmar e vale uma vez", async () => {
    const [a, b, pc] = [await aluno(), await aluno(), await codey("PC da Ana")];
    expect(pc.codigo).toMatch(/^[A-HJKMNP-Z]{8}$/);
    expect(await pc.situacao()).toEqual({ situacao: "esperando" });
    const primeiro = await digitar(a, `${pc.codigo.slice(0, 4).toLowerCase()}-${pc.codigo.slice(4)}`, false);
    expect(primeiro).toContain("PC da Ana");
    expect(await banco.dispositivo.count({ where: { userId: a.id } })).toBe(0);
    expect(await digitar(a, pc.codigo)).toContain("PC da Ana conectado");
    expect(await pc.situacao()).toEqual({ situacao: "pareado", nome: "Aluno", conta: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) });
    // Reusado pela mesma pessoa ou por outra.
    for (const n of [a, b]) expect(await digitar(n, pc.codigo)).toContain(ERRADO);
    expect(await banco.dispositivo.count({ where: { userId: b.id } })).toBe(0);
    expect(await (await a.pedir(TELA)).text()).toContain("PC da Ana");
  });

  test("errado, vencido ou trocado por um código novo não conecta", async () => {
    const a = await aluno();
    for (const ruim of ["", "ABCDEFGH", "ABC", "12345678", "x".repeat(5000)]) expect(await digitar(a, ruim)).toContain(ERRADO);
    const vencido = await codey();
    await banco.pareamento.updateMany({ where: {}, data: { expiraEm: new Date(Date.now() - 1000) } });
    expect(await vencido.situacao()).toEqual({ situacao: "vencido" });
    expect(await digitar(a, vencido.codigo)).toContain(ERRADO);
    expect(await banco.dispositivo.count({ where: { userId: a.id } })).toBe(0);
  });

  test("duas pessoas com o mesmo código ao mesmo tempo: só uma fica com o computador", async () => {
    const [a, b, pc] = [await aluno(), await aluno(), await codey()];
    const r = await Promise.all([digitar(a, pc.codigo), digitar(b, pc.codigo)]);
    expect(r.filter((x) => x.includes("conectado")).length).toBe(1);
    expect(await banco.dispositivo.count({ where: { userId: { in: [a.id, b.id] } } })).toBe(1);
  });

  test("limite de tentativas por conta e por endereço, até com o código certo", async () => {
    const a = await aluno();
    for (let i = 0; i < 10; i++) expect(await digitar(a, "ABCDEFGH")).toContain(ERRADO);
    const pc = await codey();
    expect(await digitar(a, pc.codigo)).toContain("Muitas tentativas");
    // Outras contas no mesmo endereço: 100 no total.
    let barrou = 0;
    for (let c = 0; c < 11; c++) {
      const n = await aluno("Rede", "mesma-rede");
      for (let i = 0; i < 10; i++) if ((await digitar(n, "ABCDEFGH")).includes("Muitas tentativas")) barrou++;
    }
    expect(barrou).toBe(10);
    expect(await pc.situacao()).toEqual({ situacao: "esperando" });
    // E quem pede códigos sem parar.
    const n = navegadorDe(amb.url, "abuso");
    let ultimo = 0;
    for (let i = 0; i < 61; i++) ultimo = (await n.json("/api/codey/parear", { nomePc: "x", chaveHash: randomBytes(32).toString("hex") })).status;
    expect(ultimo).toBe(429);
  });

  test("no máximo 5 computadores, mesmo com dois códigos juntos", async () => {
    const a = await aluno();
    for (let i = 0; i < 4; i++) await banco.dispositivo.create({ data: { userId: a.id, nomePc: `PC ${i}`, chaveHash: randomBytes(32).toString("hex") } });
    const [x, y] = [await codey(), await codey()];
    const r = await Promise.all([digitar(a, x.codigo), digitar(a, y.codigo)]);
    expect(r.filter((t) => t.includes("Desconecte um antes")).length).toBe(1);
    expect(await banco.dispositivo.count({ where: { userId: a.id, revogadoEm: null } })).toBe(5);
  });

  test("pedido malformado não cria código, e o banco guarda só resumos", async () => {
    const n = navegadorDe(amb.url, "malformado");
    for (const corpo of [{}, { nomePc: "x" }, { nomePc: "x", chaveHash: "y" }, { nomePc: "a\nb", chaveHash: "a".repeat(64) }, { nomePc: "x", chaveHash: "a".repeat(64), chave: "z" }]) expect((await n.json("/api/codey/parear", corpo)).status).toBe(400);
    const pc = await codey();
    expect(JSON.stringify(await banco.pareamento.findMany())).not.toMatch(new RegExp(`${pc.codigo}|${pc.chave}`));
  });
});

describe("portal e ponte juntos", () => {
  test("parear, conectar, conversar, revogar pela tela: cai na hora", async () => {
    const [a, b, pc] = [await aluno("Ana"), await aluno("Beto"), await codey("PC da Ana")];
    await digitar(a, pc.codigo);
    const c = await abrirCodey(pc.chave);
    const [ta, tb] = [await abrirTela(a), await abrirTela(b)];
    c.ws.send(JSON.stringify({ versao: 1, tipo: "fala", autor: "ia", texto: "Pronto." }));
    await expect.poll(() => ta.chegou.at(-1)?.mensagem?.texto).toBe("Pronto.");
    const { id } = await banco.dispositivo.findFirstOrThrow({ where: { userId: a.id } });
    ta.ws.send(JSON.stringify({ versao: 1, tipo: "comando", envio: 1, aparelho: id, mensagem: { versao: 1, tipo: "parar", projeto: "Jogo" } }));
    await expect.poll(() => c.chegou).toEqual([{ versao: 1, tipo: "parar", projeto: "Jogo" }]);
    expect(JSON.stringify(tb.chegou)).not.toContain("Ana");
    expect(await (await a.pedir(TELA)).text()).toContain("Ligado agora");

    // B manda o formulário com o id do computador de A: nada acontece.
    const f = (await formularios(a, TELA)).find((x) => x.tem("id", id))!;
    await f.enviar(b);
    await new Promise((r) => setTimeout(r, 200));
    expect(c.fim).toBe(0);
    const inicio = Date.now();
    await f.enviar(a);
    await expect.poll(() => c.fim, { interval: 10 }).toBe(4401);
    expect(Date.now() - inicio).toBeLessThan(3000);
    const denovo = ligar("/codey", [], { headers: { Authorization: `Bearer ${pc.chave}` } });
    await expect.poll(() => denovo.recusa).toBe(401);
    expect(await pc.situacao()).toEqual({ situacao: "revogado" });
    expect((await pc.pedir("/api/codey/progresso")).status).toBe(401);
    const html = await (await a.pedir(TELA)).text();
    expect(html).toContain("Nenhum computador conectado");
    expect(html).toContain("Desconectado por você:");
    expect((await banco.registroPonte.findMany({ where: { userId: a.id }, orderBy: { criadoEm: "asc" } })).map((r) => [r.acao, r.tipo])).toEqual([["parear", null], ["conectar", null], ["comando", "parar"], ["revogar", "aluno"]]);
  });

  test("trocar a senha derruba o Codey e as telas das outras sessões; a tela de quem trocou fica", async () => {
    const [a, pc] = [await aluno(), await codey()];
    await digitar(a, pc.codigo);
    const outra = navegadorDe(amb.url, "outro-lugar");
    await outra.entrar(a.email, SENHA);
    const [c, minha, deFora] = [await abrirCodey(pc.chave), await abrirTela(a), await abrirTela(outra)];
    const r = await (await chamarAcao(a, "/app/perfil", acao("trocarSenha"), { atual: SENHA, nova: "outra-senha-456", confirmar: "outra-senha-456" })).text();
    expect(r).toContain("Conecte de novo o Codey");
    await expect.poll(() => [c.fim, deFora.fim]).toEqual([4401, 4401]);
    expect(minha.fim).toBe(0);
  });

  test("o admin suspende: tudo cai; reativa: a mesma chave volta", async () => {
    const admin = navegadorDe(amb.url, "admin");
    await admin.entrar(amb.admin.email, amb.admin.senha);
    const [a, pc] = [await aluno(), await codey()];
    await digitar(a, pc.codigo);
    const [c, t] = [await abrirCodey(pc.chave), await abrirTela(a)];
    const alternar = async (situacao: string) => (await formularios(admin, `/admin/alunos/${a.id}`)).find((f) => f.tem("situacao", situacao))!.enviar(admin);
    await alternar("SUSPENSO");
    await expect.poll(() => [c.fim, t.fim]).toEqual([4403, 4403]);
    expect((await a.json("/api/ponte/bilhete", {})).status).toBe(403);
    expect((await pc.pedir("/api/codey/progresso")).status).toBe(403);
    const novo = await codey();
    expect(await digitar(a, novo.codigo)).toContain("não pode conectar");
    await alternar("ATIVO");
    await abrirCodey(pc.chave);
  });

  test("sair do portal derruba a tela, e o Codey continua", async () => {
    const [a, pc] = [await aluno(), await codey()];
    await digitar(a, pc.codigo);
    const [c, t] = [await abrirCodey(pc.chave), await abrirTela(a)];
    await a.sair();
    await expect.poll(() => t.fim).toBe(4401);
    expect(c.fim).toBe(0);
    // O aluno desconecta pelo próprio PC.
    expect((await pc.pedir("/api/codey/parear", { method: "DELETE" })).status).toBe(200);
    await expect.poll(() => c.fim).toBe(4401);
  });
});

test("sessão encerrada no banco, com o cookie ainda no navegador: vale como quem não entrou", async () => {
  const a = await aluno();
  await banco.session.deleteMany({ where: { userId: a.id } });
  expect((await a.json("/api/ponte/bilhete", {})).status).toBe(401);
  const inscricao = { endpoint: "https://fcm.googleapis.com/teste/x", keys: { p256dh: "p", auth: "a" } };
  expect((await a.json("/api/push/inscrever", inscricao)).status).toBe(401);
  expect((await a.pedir("/api/push/inscrever", { method: "DELETE", body: JSON.stringify(inscricao) })).status).toBe(401);
  // Sem ir e voltar para sempre entre o login e a área do aluno.
  expect(await a.vai("/entrar")).toBe("200");
  expect(await a.vai("/app/acompanhar")).toContain("/entrar");
});

test("progresso por HTTP: confirma, não repete, recusa o futuro e devolve o que já tem", async () => {
  await banco.missao.create({ data: { id: "s01-m1", versao: 1, semana: 1, ordem: 1, conteudo: { modelo: "pagina", passos: [{}, {}] } } });
  const [a, pc] = [await aluno(), await codey()];
  await digitar(a, pc.codigo);
  const passo = (n: number, mais: object = {}) => ({ versao: 1, tipo: "passo-feito", projeto: "Meu site", missao: { id: "s01-m1", versao: 1, passo: n }, comGuia: false, feitoEm: "2026-12-20T10:00:00.000Z", ...mais });
  const mandar = async (corpo: object) => {
    const r = await pc.pedir("/api/codey/progresso", { method: "POST", body: JSON.stringify(corpo) });
    return [r.status, (await r.json()).resultado];
  };
  // Juntos e repetidos, pela ponte e por aqui: uma linha só.
  const c = await abrirCodey(pc.chave);
  c.ws.send(JSON.stringify(passo(1)));
  const juntos = await Promise.all([mandar(passo(1)), mandar(passo(1)), mandar(passo(1))]);
  expect(juntos.every(([s]) => s === 200)).toBe(true);
  expect(await mandar(passo(1))).toEqual([200, "repetido"]);
  expect(await mandar(passo(2, { feitoEm: new Date(Date.now() + 3_600_000).toISOString() }))).toEqual([422, "data-no-futuro"]);
  expect(await mandar(passo(3))).toEqual([422, "passo-invalido"]);
  expect(await mandar(passo(1, { missao: { id: "s09-m1", versao: 1, passo: 1 } }))).toEqual([422, "missao-desconhecida"]);
  expect((await mandar({ versao: 1, tipo: "fala", autor: "ia", texto: "oi" }))[0]).toBe(400);
  const { passos } = await (await pc.pedir(`/api/codey/progresso?projeto=${encodeURIComponent("Meu site")}`)).json();
  expect(passos).toEqual([{ projeto: "Meu site", missao: { id: "s01-m1", versao: 1, passo: 1 }, comGuia: false, feitoEm: "2026-12-20T10:00:00.000Z" }]);
  expect(await banco.progressoMissao.count({ where: { userId: a.id } })).toBe(1);
});

test("passe: só com acesso ativo, assinado e preso ao computador; suspenso ou desconectado não recebe", async () => {
  const [a, pc] = [await aluno(), await codey()];
  await digitar(a, pc.codigo);
  const pedir = async () => {
    const r = await pc.pedir("/api/codey/passe");
    return { status: r.status, corpo: await r.json() };
  };
  expect((await pedir()).corpo.passe).toBeNull();
  const curso = await banco.course.create({ data: { slug: "passe", titulo: "Passe", descricao: "x" } });
  const plano = await banco.plan.create({ data: { nome: "Passe", slug: "passe", precoCentavos: 0, cursos: { create: { courseId: curso.id } } } });
  const assinatura = await banco.subscription.create({ data: { userId: a.id, planId: plano.id, status: "ATIVA", precoCentavos: 0, periodicidade: "UNICA", cicloFimEm: new Date(Date.now() + 86_400_000) } });
  const { corpo } = await pedir();
  const [dados, assinado] = corpo.passe.split(".");
  expect(verify(null, Buffer.from(dados), parDoPasse.publicKey, Buffer.from(assinado, "base64url"))).toBe(true);
  const agora = Date.parse(corpo.agora);
  expect(JSON.parse(Buffer.from(dados, "base64url").toString())).toEqual({ versao: 1, aparelho: createHash("sha256").update(pc.chave).digest("hex"), emitidoEm: agora, validoAte: agora + 14 * 86_400_000 });
  await banco.subscription.update({ where: { id: assinatura.id }, data: { cicloFimEm: new Date(Date.now() - 1000) } });
  expect((await pedir()).corpo.passe).toBeNull();
  await banco.user.update({ where: { id: a.id }, data: { situacao: "SUSPENSO" } });
  expect((await pedir()).status).toBe(403);
  await pc.pedir("/api/codey/parear", { method: "DELETE" });
  expect((await pedir()).status).toBe(401);
  expect((await fetch(`${amb.url}/api/codey/passe`)).status).toBe(401);
});

// Por último: a ponte morre e o portal nem percebe.
test("ponte fora do ar: o portal continua, e nenhuma chave foi parar no log", async () => {
  const [a, pc] = [await aluno(), await codey("PC sem ponte")];
  ponte.kill("SIGKILL");
  await new Promise((r) => ponte.once("exit", r));
  expect(await digitar(a, pc.codigo)).toContain("conectado");
  expect(await (await a.pedir(TELA)).text()).toContain("Desligado");
  expect(await a.vai("/app")).toBe("200");
  expect((await fetch(`${amb.url}/api/health`)).status).toBe(200);
  expect(logPonte()).toContain('"entrou"');
  for (const s of [...chavesUsadas, "bilhete.", "Pronto."]) expect(logPonte() + amb.registro()).not.toContain(s);
});
