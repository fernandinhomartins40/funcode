// Falhas achadas na revisão do portal (P7). Cada teste falhava antes da correção, ou guarda algo conferido nela.
import { execFileSync } from "node:child_process";
import { createECDH, createHash, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import webpush from "web-push";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { acoesPublicadas, chamarAcao, formularios, navegadorDe, subirAmbiente } from "./ambiente";

type Navegador = ReturnType<typeof navegadorDe>;
const SENHA = "senha-de-teste-123";
let amb: Awaited<ReturnType<typeof subirAmbiente>>;
let banco: PrismaClient;
let admin: Navegador;
let senhaHash = "";
let cursoId = "";
let licaoId = "";
let serie = 0;

beforeAll(async () => {
  const vapid = webpush.generateVAPIDKeys();
  amb = await subirAmbiente({ VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey, VAPID_SUBJECT: "https://exemplo.test" });
  banco = new PrismaClient({ datasourceUrl: amb.env.DATABASE_URL });
  admin = navegadorDe(amb.url, "admin");
  expect(await admin.entrar(amb.admin.email, amb.admin.senha)).toBe(true);
  await navegadorDe(amb.url, "molde").json("/api/cadastro", { nome: "Molde", email: "molde@exemplo.test", senha: SENHA, confirmarSenha: SENHA, maior: true });
  senhaHash = (await banco.user.findUniqueOrThrow({ where: { email: "molde@exemplo.test" } })).senhaHash;
  cursoId = (await banco.course.update({ where: { slug: "fun-code" }, data: { publicado: true } })).id;
  const modulo = await banco.module.create({ data: { courseId: cursoId, titulo: "Semana 1", ordem: 1 } });
  licaoId = (await banco.lesson.create({ data: { moduleId: modulo.id, titulo: "Lição", ordem: 1, conteudo: { blocos: [{ tipo: "texto", texto: "conteúdo pago" }] } } })).id;
});
afterAll(async () => {
  await banco?.$disconnect();
  await amb?.parar();
});

const pessoa = (nome = "Pessoa", mais: object = {}) => banco.user.create({ data: { nome: `${nome} ${++serie}`, email: `r${serie}@exemplo.test`, senhaHash, ...mais } });
async function logado(email: string) {
  const n = navegadorDe(amb.url, email);
  expect(await n.entrar(email, SENHA)).toBe(true);
  return n;
}
const texto = async (n: Navegador, rota: string) => (await n.pedir(rota)).text();
/** O formulário da página que tem estes campos. */
async function formulario(n: Navegador, rota: string, ...campos: string[]) {
  const f = (await formularios(n, rota)).find((x) => campos.every((c) => x.html.includes(`name="${c}"`)));
  if (!f) throw new Error(`Sem formulário com ${campos.join(", ")} em ${rota}`);
  return f;
}

/** Salva a turma como a tela do admin, que só funciona com JavaScript. */
const salvarTurma = (id: string, mais: Record<string, string>) =>
  chamarAcao(admin, `/admin/turmas/${id}/dados`, acoesPublicadas().find((a) => a.nome === "salvarTurma")!.id, { id, nome: "Turma salva", courseId: cursoId, modalidade: "ONLINE", linkOnline: "https://sala.exemplo.test/x", ...mais });

describe("conta suspensa", () => {
  test("equipe suspensa perde o painel, o curso e os atalhos na hora; reativada, volta", async () => {
    for (const [papel, area] of [["INSTRUTOR", "/professor"], ["ADMIN", "/admin"]] as const) {
      const u = await pessoa("Equipe", { papel });
      const n = await logado(u.email);
      expect(await n.vai(area)).toBe("200");
      expect(await n.vai(`/app/licao/${licaoId}`)).toBe("200");
      await (await formulario(admin, `/admin/alunos/${u.id}`, "situacao")).enviar(admin);
      expect((await banco.user.findUniqueOrThrow({ where: { id: u.id } })).situacao).toBe("SUSPENSO");
      expect(await n.vai(area)).toBe("/app?erro=sem-permissao");
      expect(await n.vai(`/app/licao/${licaoId}`)).toBe("404");
      const inicio = await texto(n, "/app");
      expect(inicio).toContain("Seu acesso está suspenso");
      expect(inicio).not.toContain(`href="${area}"`);
      await banco.user.update({ where: { id: u.id }, data: { situacao: "ATIVO" } });
      expect(await n.vai(area)).toBe("200");
    }
  });

  test("o comando do contêiner devolve o acesso a um administrador suspenso", async () => {
    const u = await pessoa("Dono", { papel: "ADMIN", situacao: "SUSPENSO" });
    const db = path.resolve("../../packages/db");
    execFileSync(process.execPath, [path.join(db, "node_modules/tsx/dist/cli.mjs"), "prisma/criar-admin.ts"], { cwd: db, env: { ...amb.env, ADMIN_EMAIL: u.email, ADMIN_PASSWORD: undefined } });
    expect(await (await logado(u.email)).vai("/admin")).toBe("200");
  });

  test("aluno suspenso não vê a sala nem as datas da turma", async () => {
    const u = await pessoa("Aluno");
    const t = await banco.cohort.create({ data: { nome: "Turma com sala", courseId: cursoId, modalidade: "ONLINE", linkOnline: "https://sala.exemplo.test/x", membros: { create: { userId: u.id } } } });
    await banco.cohortMeeting.create({ data: { cohortId: t.id, ordem: 1, data: new Date(Date.now() + 86_400_000), modalidade: "REMOTO", linkOnline: "https://sala.exemplo.test/x" } });
    const n = await logado(u.email);
    for (const rota of ["/app", "/app/turma"]) expect(await texto(n, rota)).toContain("sala.exemplo.test");
    await banco.user.update({ where: { id: u.id }, data: { situacao: "SUSPENSO" } });
    for (const rota of ["/app", "/app/turma"]) {
      const html = await texto(n, rota);
      expect(html, rota).not.toContain("sala.exemplo.test");
      expect(html, rota).toContain("acesso está suspenso");
    }
  });
});

describe("senha", () => {
  const link = async (userId: string) => {
    const token = randomBytes(32).toString("hex");
    await banco.passwordResetToken.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiraEm: new Date(Date.now() + 3_600_000) } });
    return token;
  };

  test("senha provisória e troca de senha anulam o link de recuperação que estava aberto", async () => {
    const u = await pessoa();
    const n = await logado(u.email);
    let token = await link(u.id);
    await (await formulario(n, "/app/perfil", "atual", "nova")).enviar(n, { atual: SENHA, nova: "senha-nova-456", confirmar: "senha-nova-456" });
    expect((await n.json("/api/redefinir-senha", { token, senha: "invasor-123" })).status).toBe(400);

    token = await link(u.id);
    const provisoria = (await formularios(admin, `/admin/alunos/${u.id}`)).find((f) => f.html.includes("Sim, gerar"))!;
    expect(await (await provisoria.enviar(admin)).text()).toContain("mostrada só agora");
    expect((await n.json("/api/redefinir-senha", { token, senha: "invasor-123" })).status).toBe(400);
  });

  test("a senha provisória não pode ser mantida como definitiva", async () => {
    const u = await pessoa("Provisória", { precisaTrocarSenha: true });
    const n = await logado(u.email);
    await (await formulario(n, "/trocar-senha", "atual", "nova")).enviar(n, { atual: SENHA, nova: SENHA, confirmar: SENHA });
    expect(await n.vai("/app")).toBe("/trocar-senha");
  });

  test("o cookie da sessão não é lido pela página, não viaja entre sites e muda a cada entrada", async () => {
    const u = await pessoa();
    const n = navegadorDe(amb.url, u.email);
    const valores = new Set<string>();
    for (let i = 0; i < 2; i++) {
      await n.entrar(u.email, SENHA);
      valores.add([...n.cookies].find(([k]) => k.endsWith("session-token"))![1]);
    }
    expect(valores.size).toBe(2);
    const { csrfToken } = await (await n.pedir("/api/auth/csrf")).json();
    const r = await n.pedir("/api/auth/callback/credentials", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ csrfToken, email: u.email, senha: SENHA, callbackUrl: "https://fora.exemplo.test/" }) });
    expect(r.headers.getSetCookie().find((c) => c.includes("session-token"))).toMatch(/HttpOnly;.*SameSite=Lax/i);
    expect(r.headers.get("location")).not.toContain("fora.exemplo.test");
  });
});

describe("avisos no aparelho", () => {
  const chaves = () => {
    const e = createECDH("prime256v1");
    return { p256dh: e.generateKeys("base64url"), auth: randomBytes(16).toString("base64url") };
  };

  test("só aceita endereço dos serviços de aviso dos navegadores", async () => {
    const u = await pessoa();
    const n = await logado(u.email);
    const manda = async (endpoint: string) => (await n.json("/api/push/inscrever", { endpoint, keys: chaves() })).status;
    for (const ruim of [
      "https://127.0.0.1/x", "https://localhost/x", "https://10.0.0.5/x", "https://banco:5432/x", "https://exemplo.test/x", "http://fcm.googleapis.com/x",
      "https://fcm.googleapis.com:8443/x", "https://fcm.googleapis.com.exemplo.test/x", "https://fcm.googleapis.com@exemplo.test/x", "https://xfcm.googleapis.com/x", "https://pessoa:senha@fcm.googleapis.com/x", "nada",
    ]) expect(await manda(ruim), ruim).toBe(400);
    expect(await banco.pushSubscription.count({ where: { userId: u.id } })).toBe(0);
    const bons = ["https://fcm.googleapis.com/fcm/send/a", "https://updates.push.services.mozilla.com/wpush/v2/a", "https://web.push.apple.com/a", "https://wns2-bl2p.notify.windows.com/w/?token=a"];
    for (const bom of bons) expect(await manda(bom), bom).toBe(200);
    expect(await banco.pushSubscription.count({ where: { userId: u.id } })).toBe(bons.length);
  });

  test("sair, trocar a senha ou outra pessoa entrar no mesmo navegador: o aviso para; sessão só vencida não apaga", async () => {
    const [ana, beto] = [await pessoa(), await pessoa()];
    const endpoint = `https://fcm.googleapis.com/fcm/send/${ana.id}`;
    const tem = () => banco.pushSubscription.findUnique({ where: { endpoint } });
    const inscrever = async (n: Awaited<ReturnType<typeof logado>>) => expect((await n.json("/api/push/inscrever", { endpoint, keys: chaves() })).status).toBe(200);
    const entrou = (n: Awaited<ReturnType<typeof logado>>) => n.pedir("/api/push/inscrever", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint }) });

    const n = await logado(ana.email);
    const outroAparelho = await logado(ana.email);
    await inscrever(n);
    await outroAparelho.sair();
    expect(await tem(), "sair de outro aparelho não mexe neste").not.toBeNull();
    await n.sair();
    expect(await tem(), "saiu daqui").toBeNull();

    // Sessão que venceu sozinha é limpa ao entrar de novo, e a inscrição passa para a sessão nova.
    const antiga = await logado(ana.email);
    await inscrever(antiga);
    const { sessaoId } = (await tem())!;
    await banco.session.update({ where: { id: sessaoId! }, data: { expiraEm: new Date(Date.now() - 60_000) } });
    const nova = await logado(ana.email);
    expect(await banco.session.count({ where: { id: sessaoId! } })).toBe(0);
    expect(await tem()).toMatchObject({ userId: ana.id, sessaoId });
    expect((await entrou(nova)).status).toBe(200);
    expect((await tem())!.sessaoId).not.toBe(sessaoId);

    // Outra pessoa entra no mesmo navegador sem a primeira ter saído.
    const doBeto = await logado(beto.email);
    expect((await entrou(navegadorDe(amb.url, "ninguem@exemplo.test"))).status).toBe(401);
    expect((await entrou(doBeto)).status).toBe(200);
    expect(await tem()).toBeNull();

    // Encerrada à força, como na troca de senha.
    await inscrever(nova);
    await banco.session.deleteMany({ where: { userId: ana.id } });
    expect(await tem()).toBeNull();
  });

  test("cada pessoa guarda no máximo dez aparelhos: o mais antigo sai", async () => {
    const u = await pessoa();
    const n = await logado(u.email);
    for (let i = 0; i < 12; i++) expect((await n.json("/api/push/inscrever", { endpoint: `https://fcm.googleapis.com/fcm/send/${u.id}-${i}`, keys: chaves() })).status).toBe(200);
    const ficaram = await banco.pushSubscription.findMany({ where: { userId: u.id }, select: { endpoint: true } });
    expect(ficaram).toHaveLength(10);
    expect(ficaram.some((f) => f.endpoint.endsWith("-11"))).toBe(true);
    expect(ficaram.some((f) => f.endpoint.endsWith("-0"))).toBe(false);
  });

  test("endereço estranho que já estava no banco não é chamado", async () => {
    let batidas = 0;
    const isca = createServer((s) => (batidas++, s.on("error", () => {}), s.destroy()));
    await new Promise<void>((ok) => isca.listen(0, "127.0.0.1", ok));
    const { port } = isca.address() as { port: number };
    const u = await pessoa();
    const t = await banco.cohort.create({ data: { nome: "Turma do aviso", courseId: cursoId, membros: { create: { userId: u.id } } } });
    await banco.pushSubscription.create({ data: { userId: u.id, endpoint: `https://127.0.0.1:${port}/x`, ...chaves() } });
    await (await formulario(admin, "/admin/avisos", "titulo", "corpo")).enviar(admin, { cohortId: t.id, titulo: "Oi", corpo: "Teste" });
    expect(await banco.notification.count({ where: { userId: u.id } })).toBe(1);
    expect(batidas).toBe(0);
    await new Promise((ok) => isca.close(ok));
  });
});

describe("o que entra e o que sai", () => {
  test("rota de API só lê JSON declarado e de tamanho razoável", async () => {
    const u = await pessoa();
    const n = await logado(u.email);
    const bom = { endpoint: `https://fcm.googleapis.com/fcm/send/${u.id}`, keys: { p256dh: "x", auth: "y" } };
    // Formulário de outro endereço só consegue mandar estes tipos sem pedir licença ao navegador.
    for (const tipo of ["text/plain", "application/x-www-form-urlencoded", "multipart/form-data"]) {
      expect((await n.pedir("/api/push/inscrever", { method: "POST", headers: { "Content-Type": tipo }, body: JSON.stringify(bom) })).status, tipo).toBe(400);
    }
    expect((await n.json("/api/push/inscrever", { ...bom, lixo: "x".repeat(70_000) })).status).toBe(400);
    expect(await banco.pushSubscription.count({ where: { userId: u.id } })).toBe(0);
    expect((await n.json("/api/push/inscrever", bom)).status).toBe(200);
  });

  test("cabeçalhos de proteção em tela, API e arquivo", async () => {
    for (const rota of ["/entrar", "/api/health", "/sw.js", "/nao-existe"]) {
      const h = (await fetch(amb.url + rota)).headers;
      const csp = h.get("content-security-policy") ?? "";
      for (const regra of ["default-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"]) expect(csp, rota).toContain(regra);
      expect(csp, rota).not.toContain("unsafe-eval");
      expect([h.get("x-content-type-options"), h.get("x-frame-options"), h.get("x-powered-by")], rota).toEqual(["nosniff", "DENY", null]);
    }
    expect((await fetch(`${amb.url}/redefinir-senha/${"a".repeat(64)}`)).headers.get("referrer-policy")).toBe("no-referrer");
  });

  test("texto de pessoa e de aviso nunca vira HTML; link de sala só com https", async () => {
    const ruim = '<img src=x onerror="alert(1)">';
    const u = await pessoa(ruim);
    const t = await banco.cohort.create({ data: { nome: `Turma ${ruim}`, courseId: cursoId, membros: { create: { userId: u.id } } } });
    await (await formulario(admin, "/admin/avisos", "titulo", "corpo")).enviar(admin, { cohortId: t.id, titulo: ruim, corpo: ruim });
    const n = await logado(u.email);
    for (const [quem, rota] of [[n, "/app"], [n, "/app/notificacoes"], [n, "/app/perfil"], [n, "/app/turma"], [admin, "/admin/alunos"], [admin, `/admin/alunos/${u.id}`], [admin, `/admin/turmas/${t.id}`], [admin, "/admin/auditoria"]] as const) {
      const html = await texto(quem, rota);
      expect(html, rota).not.toContain("<img src=x");
      expect(html, rota).toContain("&lt;img src=x");
    }
    const sala = async () => (await banco.cohort.findUniqueOrThrow({ where: { id: t.id } })).linkOnline;
    for (const linkOnline of ["javascript:alert(1)", "http://sala.exemplo.test", "data:text/html,x", " https://a.test/ javascript:x"]) expect(await (await salvarTurma(t.id, { linkOnline })).text()).toContain("precisa começar com https");
    expect(await sala()).toBeNull();
    await salvarTurma(t.id, {});
    expect(await sala()).toBe("https://sala.exemplo.test/x");
  });

  test("a planilha de alunos não leva fórmula, nem deixa o texto sair da célula", async () => {
    await banco.user.create({ data: { nome: '=HYPERLINK("https://x.test";"a")', email: "formula@exemplo.test", telefone: "+5518900000000", senhaHash } });
    await banco.user.create({ data: { nome: 'Nome";"extra\r\n@SUM(1)', email: "aspas@exemplo.test", telefone: "-1", senhaHash } });
    const csv = await texto(admin, "/admin/relatorios/alunos.csv");
    expect(csv).toContain(`"'=HYPERLINK(""https://x.test"";""a"")"`);
    expect(csv).toContain(`"'+5518900000000"`);
    expect(csv).toContain(`"'-1"`);
    expect(csv).toContain('"Nome"";""extra');
    expect(csv).not.toMatch(/(^|;)"[=+@-]/m);
  });

  test("número de vagas absurdo é recusado com aviso, sem derrubar a página", async () => {
    const t = await banco.cohort.create({ data: { nome: "Turma enorme", courseId: cursoId, modalidade: "ONLINE", linkOnline: "https://sala.exemplo.test/x", vagas: 5 } });
    const r = await salvarTurma(t.id, { vagas: "99999999999" });
    expect(r.status).toBe(200);
    expect(await r.text()).toContain("de 1 a 10.000");
    expect((await banco.cohort.findUniqueOrThrow({ where: { id: t.id } })).vagas).toBe(5);
  });
});
