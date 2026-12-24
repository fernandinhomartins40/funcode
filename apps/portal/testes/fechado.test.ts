// O portal como vai ao ar: cadastro fechado e sem envio de e-mail.
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, expect, test } from "vitest";
import { formularios, navegadorDe, subirAmbiente } from "./ambiente";

let amb: Awaited<ReturnType<typeof subirAmbiente>>;
let banco: PrismaClient;

beforeAll(async () => {
  amb = await subirAmbiente({ CADASTRO_ABERTO: "", SMTP_HOST: "", SMTP_USER: "", SMTP_PASS: "" });
  banco = new PrismaClient({ datasourceUrl: amb.env.DATABASE_URL });
});
afterAll(async () => {
  await banco?.$disconnect();
  await amb?.parar();
});

const SENHA = "senha-de-teste-123";
const conta = { nome: "Pessoa de Teste", email: "curioso@exemplo.test", senha: SENHA, confirmarSenha: SENHA, maior: true };

test("cadastro fechado: a tela avisa, não há formulário e o servidor recusa", async () => {
  const n = navegadorDe(amb.url);
  expect(await (await n.pedir("/cadastro")).text()).toContain("As inscrições ainda não abriram");
  expect(await formularios(n, "/cadastro")).toHaveLength(0);
  expect(await (await n.pedir("/entrar")).text()).not.toContain('href="/cadastro"');
  const r = await n.json("/api/cadastro", conta);
  expect(r.status).toBe(403);
  expect((await r.json()).erro).toContain("ainda não abriram");
  expect(await banco.user.count()).toBe(1);
});

test("com o cadastro fechado, o admin cria a conta e a pessoa entra", async () => {
  const admin = navegadorDe(amb.url, "admin");
  expect(await admin.entrar(amb.admin.email, amb.admin.senha)).toBe(true);
  const formulario = (await formularios(admin, "/admin/alunos")).find((f) => f.html.includes('name="papel"') && f.html.includes('name="nome"'))!;
  const html = await (await formulario.enviar(admin, { nome: "Aluna Convidada", email: "convidada@exemplo.test", papel: "ALUNO" })).text();
  const senha = /mostrada só agora: ([\w-]+)/.exec(html)?.[1];
  expect(senha).toBeTruthy();
  const aluna = navegadorDe(amb.url, "aluna");
  expect(await aluna.entrar("convidada@exemplo.test", senha!)).toBe(true);
  expect(await aluna.vai("/app")).toBe("/trocar-senha");
});

test("sem e-mail: a tela não promete envio, nenhum token nasce e nada vai para o log", async () => {
  const n = navegadorDe(amb.url, "rec");
  const html = await (await n.pedir("/recuperar-senha")).text();
  expect(html).toContain("ainda não envia e-mail");
  expect(html).not.toContain("Enviamos um link");
  expect(await formularios(n, "/recuperar-senha")).toHaveLength(0);
  const existe = await n.json("/api/recuperar-senha", { email: amb.admin.email });
  const naoExiste = await n.json("/api/recuperar-senha", { email: "fantasma@exemplo.test" });
  expect(existe.status).toBe(503);
  expect([existe.status, await existe.text()]).toEqual([naoExiste.status, await naoExiste.text()]);
  expect(await banco.passwordResetToken.count()).toBe(0);
  expect(amb.registro()).not.toContain("/redefinir-senha/");
});

// Por último: derruba o banco.
test("saúde: diz só se está de pé, com o banco no ar e fora dele", async () => {
  const saude = async () => {
    const r = await fetch(`${amb.url}/api/health`);
    return [r.status, await r.text()];
  };
  expect(await saude()).toEqual([200, '{"ok":true}']);
  await amb.pararBanco();
  expect(await saude()).toEqual([503, '{"ok":false}']);
});
