import { createHash, randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { navegadorDe, subirAmbiente } from "./ambiente";
import { correioFalso } from "./correio";

let amb: Awaited<ReturnType<typeof subirAmbiente>>;
let banco: PrismaClient;
let correio: Awaited<ReturnType<typeof correioFalso>>;

beforeAll(async () => {
  correio = await correioFalso();
  amb = await subirAmbiente(correio.env);
  banco = new PrismaClient({ datasourceUrl: amb.env.DATABASE_URL });
});
afterAll(async () => {
  await banco?.$disconnect();
  await amb?.parar();
  await correio?.parar();
});

const navegador = (ip?: string) => navegadorDe(amb.url, ip);

const SENHA = "senha-de-teste-123";
const conta = (email: string) => ({ nome: "Pessoa de Teste", email, senha: SENHA, confirmarSenha: SENHA, maior: true });

async function criar(email: string, papel: "ALUNO" | "INSTRUTOR" = "ALUNO") {
  expect((await navegador(email).json("/api/cadastro", conta(email))).status).toBe(201);
  return banco.user.update({ where: { email }, data: { papel } });
}
async function logado(email: string, senha = SENHA) {
  const n = navegador(email);
  expect(await n.entrar(email, senha), `entrar ${email}`).toBe(true);
  return n;
}

describe("portal com banco novo", () => {
  test("banco começa só com o administrador e o curso", async () => {
    expect(await banco.user.count()).toBe(1);
    expect(await banco.course.count()).toBe(1);
  });

  test("criar conta exige 18 anos, não repete e-mail e não dá acesso a nada", async () => {
    const n = navegador();
    expect((await n.json("/api/cadastro", { ...conta("novo@exemplo.test"), maior: false })).status).toBe(400);
    expect((await n.json("/api/cadastro", conta("novo@exemplo.test"))).status).toBe(201);
    expect((await n.json("/api/cadastro", conta("NOVO@exemplo.test"))).status).toBe(409);
    const u = await banco.user.findUniqueOrThrow({ where: { email: "novo@exemplo.test" }, include: { assinaturas: true } });
    expect(u).toMatchObject({ papel: "ALUNO", assinaturas: [] });
    expect(u.maioridadeConfirmadaEm).toBeTruthy();
    expect(u.senhaHash).not.toContain(SENHA);
  });

  test("senha errada e conta que não existe não entram", async () => {
    await criar("errada@exemplo.test");
    expect(await navegador("a").entrar("errada@exemplo.test", "outra-senha")).toBe(false);
    expect(await navegador("a").entrar("ninguem@exemplo.test", SENHA)).toBe(false);
    expect(await banco.session.count()).toBe(0);
  });

  test("depois de 10 erros, nem a senha certa entra por um tempo", async () => {
    await criar("forca@exemplo.test");
    const n = navegador("forca-bruta");
    for (let i = 0; i < 10; i++) expect(await n.entrar("forca@exemplo.test", "errada")).toBe(false);
    expect(await n.entrar("forca@exemplo.test", SENHA)).toBe(false);
  });

  test("sem sessão, ou com cookie inventado, rota protegida manda entrar", async () => {
    const n = navegador();
    for (const rota of ["/app", "/app/trilha", "/professor", "/admin", "/admin/alunos", "/admin/relatorios/alunos.csv", "/trocar-senha"]) {
      expect(await n.vai(rota), rota).toBe(`/entrar?proximo=${encodeURIComponent(rota)}`);
    }
    n.cookies.set("authjs.session-token", "inventado");
    expect(await n.vai("/app")).toBe("/entrar?proximo=%2Fapp");
    expect(await n.vai("/admin")).toBe("/entrar?proximo=%2Fadmin");
    expect((await n.json("/api/push/inscrever", {})).status).toBe(401);
    expect((await n.pedir("/api/fuse-admin/v1/users")).status).toBe(404);
  });

  test("cada papel entra na sua área e não passa dela", async () => {
    await criar("aluno@exemplo.test");
    await criar("instrutor@exemplo.test", "INSTRUTOR");
    const esperado = {
      "aluno@exemplo.test": { "/app": "200", "/professor": "/app?erro=sem-permissao", "/admin": "/app?erro=sem-permissao", "/admin/alunos": "/app?erro=sem-permissao", "/admin/relatorios/alunos.csv": "/app?erro=sem-permissao", "/entrar/destino": "/app" },
      "instrutor@exemplo.test": { "/app": "200", "/professor": "200", "/admin": "/professor?erro=sem-permissao", "/admin/auditoria": "/professor?erro=sem-permissao", "/entrar/destino": "/professor" },
      [amb.admin.email]: { "/app": "200", "/professor": "200", "/admin": "200", "/admin/alunos": "200", "/admin/turmas": "200", "/admin/turmas/nova": "200", "/admin/avisos": "200", "/admin/auditoria": "200", "/admin/relatorios/alunos.csv": "200", "/entrar/destino": "/admin" },
    };
    for (const [email, rotas] of Object.entries(esperado)) {
      const n = await logado(email, email === amb.admin.email ? amb.admin.senha : SENHA);
      for (const [rota, destino] of Object.entries(rotas)) expect(await n.vai(rota), `${email} ${rota}`).toBe(destino);
    }
  });

  test("sair derruba a sessão, até para um cookie copiado", async () => {
    await criar("sair@exemplo.test");
    const n = await logado("sair@exemplo.test");
    const copia = navegador();
    for (const [k, v] of n.cookies) copia.cookies.set(k, v);
    expect(await copia.vai("/app")).toBe("200");
    await n.sair();
    expect(await n.vai("/app")).toContain("/entrar");
    expect(await copia.vai("/app")).toBe("/entrar?proximo=%2Fapp");
  });

  test("mudar o papel vale na hora, sem novo login", async () => {
    const u = await criar("chefe@exemplo.test");
    await banco.user.update({ where: { id: u.id }, data: { papel: "ADMIN" } });
    const n = await logado("chefe@exemplo.test");
    expect(await n.vai("/admin")).toBe("200");
    await banco.user.update({ where: { id: u.id }, data: { papel: "ALUNO" } });
    expect(await n.vai("/admin")).toBe("/app?erro=sem-permissao");
  });

  test("senha provisória obriga a trocar antes de usar", async () => {
    const u = await criar("provisoria@exemplo.test");
    await banco.user.update({ where: { id: u.id }, data: { precisaTrocarSenha: true } });
    const n = await logado("provisoria@exemplo.test");
    expect(await n.vai("/app")).toBe("/trocar-senha");
    expect(await n.vai("/trocar-senha")).toBe("200");
  });

  test("recuperar a senha: resposta igual, token de um uso, sessões antigas caem", async () => {
    const u = await criar("esqueci@exemplo.test");
    const antiga = await logado("esqueci@exemplo.test");
    const anonimo = navegador("rec");
    const existe = await anonimo.json("/api/recuperar-senha", { email: "esqueci@exemplo.test" });
    const naoExiste = await anonimo.json("/api/recuperar-senha", { email: "fantasma@exemplo.test" });
    expect([existe.status, await existe.text()]).toEqual([naoExiste.status, await naoExiste.text()]);
    await expect.poll(() => banco.passwordResetToken.count({ where: { userId: u.id } })).toBe(1);
    // O link vai por e-mail e não pode aparecer no log.
    await expect.poll(() => correio.cartas.length).toBe(1);
    expect(correio.cartas[0]).toContain("/redefinir-senha/");
    expect(amb.registro()).not.toContain("/redefinir-senha/");

    const token = randomBytes(32).toString("hex");
    await banco.passwordResetToken.create({
      data: { userId: u.id, tokenHash: createHash("sha256").update(token).digest("hex"), expiraEm: new Date(Date.now() + 60_000) },
    });
    const nova = "outra-senha-456";
    expect((await anonimo.json("/api/redefinir-senha", { token, senha: nova })).status).toBe(200);
    expect((await anonimo.json("/api/redefinir-senha", { token, senha: "mais-uma-789" })).status).toBe(400);
    expect(await antiga.vai("/app")).toBe("/entrar?proximo=%2Fapp");
    expect(await navegador("x").entrar("esqueci@exemplo.test", SENHA)).toBe(false);
    await logado("esqueci@exemplo.test", nova);
  });

  test("lição só abre para quem tem acesso; turma alheia não abre para instrutor", async () => {
    const curso = await banco.course.update({ where: { slug: "fun-code" }, data: { publicado: true } });
    const modulo = await banco.module.create({ data: { courseId: curso.id, titulo: "Semana 1", ordem: 1 } });
    const licao = await banco.lesson.create({ data: { moduleId: modulo.id, titulo: "Lição de teste", ordem: 1, conteudo: { blocos: [{ tipo: "texto", texto: "conteúdo pago" }] } } });
    const com = await criar("com@exemplo.test");
    await criar("sem@exemplo.test");
    const plano = await banco.plan.create({ data: { nome: "Teste", slug: "teste", precoCentavos: 0, cursos: { create: { courseId: curso.id } } } });
    await banco.subscription.create({
      data: { userId: com.id, planId: plano.id, status: "ATIVA", precoCentavos: 0, periodicidade: "UNICA", cicloFimEm: new Date(Date.now() + 86_400_000) },
    });
    const sim = await logado("com@exemplo.test");
    const nao = await logado("sem@exemplo.test");
    expect(await sim.vai(`/app/licao/${licao.id}`)).toBe("200");
    expect(await nao.vai(`/app/licao/${licao.id}`)).toBe("404");
    expect(await (await nao.pedir(`/app/licao/${licao.id}`)).text()).not.toContain("conteúdo pago");

    const turma = await banco.cohort.create({ data: { nome: "Turma de teste", courseId: curso.id } });
    const instrutor = await logado("instrutor@exemplo.test");
    expect(await instrutor.vai(`/professor/turmas/${turma.id}`)).toBe("404");
    await banco.cohort.update({ where: { id: turma.id }, data: { instrutor: { connect: { email: "instrutor@exemplo.test" } } } });
    expect(await instrutor.vai(`/professor/turmas/${turma.id}`)).toBe("200");
  });
});
