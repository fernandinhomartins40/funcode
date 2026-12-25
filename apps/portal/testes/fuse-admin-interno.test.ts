// O /admin pelo Fuse Control, de ponta a ponta: portal construído, banco de verdade e chamadas assinadas.
import { createHmac } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, expect, test } from "vitest";
import { subirAmbiente } from "./ambiente";

const CHAVE = "f".repeat(64);
let amb: Awaited<ReturnType<typeof subirAmbiente>>;
let banco: PrismaClient;
let serie = 0;

beforeAll(async () => {
  amb = await subirAmbiente({ FUSE_ADMIN_KEY: CHAVE, PAGAMENTO: "simulado", ASAAS_WEBHOOK_TOKEN: "t".repeat(40) });
  banco = new PrismaClient({ datasourceUrl: amb.env.DATABASE_URL });
});
afterAll(async () => {
  await banco?.$disconnect();
  await amb?.parar();
});

function pedir(metodo: string, rota: string, corpo?: object, chave = CHAVE) {
  const caminho = `/fuse-admin/v1/internal${rota}`;
  const texto = corpo ? JSON.stringify(corpo) : "";
  const ts = Date.now() - 60_000 + ++serie; // cada chamada com a sua hora
  const assinatura = createHmac("sha256", chave).update(`${ts}\n${metodo}\n${caminho}\n${texto}`).digest("hex");
  return fetch(`${amb.url}/api${caminho}`, { method: metodo, headers: { "x-fuse-timestamp": String(ts), "x-fuse-signature": assinatura }, ...(texto && { body: texto }) });
}
async function ler(rota: string) {
  const r = await pedir("GET", rota);
  const tudo = await r.text();
  expect(r.status, `${rota}: ${tudo.slice(0, 300)}`).toBe(200);
  expect(tudo, rota).not.toMatch(/\$2[aby]\$\d\d\$|senhaHash|tokenHash|chaveHash|pixCodigo/);
  return JSON.parse(tudo);
}
async function mudar(rota: string, corpo: object = {}, status = 200) {
  const r = await pedir("POST", rota, corpo);
  const d = await r.json();
  expect(r.status, `${rota}: ${JSON.stringify(d)}`).toBe(status);
  return d;
}

test("sem a chave certa nada abre, e sem assinatura não há contexto de admin", async () => {
  expect((await pedir("GET", "/visao", undefined, "x".repeat(64))).status).toBe(401);
  expect((await fetch(`${amb.url}/api/fuse-admin/v1/internal/visao`)).status).toBe(401);
  await ler("/visao");
  // Depois de uma chamada assinada, quem não entrou continua fora.
  expect((await fetch(`${amb.url}/admin`, { redirect: "manual" })).headers.get("location")).toContain("/entrar");
  expect((await pedir("GET", "/nada")).status).toBe(404);
  expect((await pedir("POST", "/visao", {})).status).toBe(404);
});

test("pessoas: criar, liberar, encerrar, suspender, senha e papel, com registro de quem fez", async () => {
  const r = await mudar("/pessoas", { nome: "Bia do Painel", email: "bia@exemplo.test", papel: "ALUNO" });
  expect(r.mensagem).toMatch(/Senha provisória/);
  expect((await mudar("/pessoas", { nome: "Bia", email: "bia@exemplo.test" }, 400)).error).toMatch(/Já existe/);
  const { pessoas } = await ler("/pessoas?q=bia");
  expect(pessoas).toHaveLength(1);
  const id = pessoas[0].id;
  const { cursos } = await ler(`/pessoas/${id}`);
  await mudar(`/pessoas/${id}/acessos`, { courseId: cursos[0].id });
  const ficha = await ler(`/pessoas/${id}`);
  expect(ficha.pessoa.assinaturas[0].status).toBe("ATIVA");
  await mudar(`/pessoas/${id}/acessos/${ficha.pessoa.assinaturas[0].id}/encerrar`);
  expect((await ler(`/pessoas/${id}`)).pessoa.assinaturas[0].status).toBe("EXPIRADA");
  await mudar(`/pessoas/${id}/situacao`, { situacao: "SUSPENSO" });
  expect((await ler("/pessoas?filtro=suspensos")).total).toBe(1);
  await mudar(`/pessoas/${id}/situacao`, { situacao: "ATIVO" });
  await mudar(`/pessoas/${id}/senha`);
  await mudar(`/pessoas/${id}/papel`, { papel: "INSTRUTOR" });
  // O endereço vale mais que o corpo.
  await mudar(`/pessoas/${id}/papel`, { id: "outro", papel: "ALUNO" });
  const { registros } = await ler("/historico?tipo=conta");
  expect(registros.length).toBeGreaterThan(4);
  expect(registros.every((x: { atorNome: string }) => x.atorNome.endsWith("(Fuse Control)"))).toBe(true);
  expect((await pedir("GET", "/pessoas/naoexiste")).status).toBe(404);
  const csv = await pedir("GET", "/alunos.csv");
  expect([csv.status, csv.headers.get("content-type")]).toEqual([200, "text/csv; charset=utf-8"]);
  expect(await csv.text()).toContain("bia@exemplo.test");
});

test("turmas: criar, encontros, alunos, chamada e fila seguem as regras das telas", async () => {
  const { cursos, instrutores } = await ler("/opcoes");
  const dados = { nome: "Turma do painel", courseId: cursos[0].id, modalidade: "ONLINE", situacao: "INSCRICOES_ABERTAS", linkOnline: "https://sala.exemplo.test", vagas: 1, instrutorId: instrutores[0].id };
  expect((await mudar("/turmas", { ...dados, linkOnline: "http://x" }, 400)).error).toMatch(/https/);
  const { cohortId } = await mudar("/turmas", dados);
  await mudar(`/turmas/${cohortId}`, { ...dados, nome: "Turma renomeada" });
  expect(await banco.cohort.count()).toBe(1);
  await mudar(`/turmas/${cohortId}/encontros-em-serie`, { primeiraData: "2027-01-05", quantidade: 2, intervaloSemanas: 1, horaInicio: "19:00", horaFim: "21:00" });
  await mudar(`/turmas/${cohortId}/encontros`, { data: "2027-02-01", modalidade: "REMOTO", titulo: "Extra" });
  await mudar(`/turmas/${cohortId}/alunos`, { email: "bia@exemplo.test" });
  const t = await ler(`/turmas/${cohortId}`);
  expect([t.turma.nome, t.turma.encontros.length, t.turma.membros.length, t.livres]).toEqual(["Turma renomeada", 3, 1, 0]);
  const [e1, e2, e3] = t.turma.encontros;
  const bia = t.turma.membros[0].user.id;
  await mudar(`/encontros/${e1.id}/chamada`, { [`presenca_${bia}`]: "PRESENTE" });
  await mudar(`/turmas/${cohortId}/encontros/${e2.id}`, { data: "2027-01-13", titulo: "Mudou", modalidade: "REMOTO" });
  await mudar(`/turmas/${cohortId}/encontros/${e2.id}/cancelar`, { motivo: "Feriado" });
  await mudar(`/turmas/${cohortId}/encontros/${e1.id}/remover`); // tem chamada: fica
  await mudar(`/turmas/${cohortId}/encontros/${e3.id}/remover`);
  const depois = (await ler(`/turmas/${cohortId}`)).turma.encontros;
  expect(depois.map((e: { id: string }) => e.id)).toEqual([e1.id, e2.id]);
  expect([depois[0].presencas[0].situacao, depois[1].motivoCancelamento]).toEqual(["PRESENTE", "Feriado"]);
  await mudar(`/turmas/${cohortId}/encontros/${e2.id}/reativar`);

  const espera = await banco.user.create({ data: { nome: "Caio", email: "caio@exemplo.test", senhaHash: "x" } });
  const naFila = () => banco.inscricao.create({ data: { userId: espera.id, nome: "Caio", email: espera.email, modalidade: "ONLINE", cohortId, fila: cohortId, listaDeEspera: true, maioridadeConfirmadaEm: new Date(), aceiteEm: new Date() } });
  const lugar = await naFila();
  expect((await ler("/filas")).filas[0].pessoas).toHaveLength(1);
  expect((await mudar(`/turmas/${cohortId}/chamar`, { fila: cohortId }, 400)).error).toMatch(/lotada/);
  await mudar(`/filas/${lugar.id}/remover`);
  await naFila();
  await mudar(`/turmas/${cohortId}/alunos/${bia}/remover`);
  await mudar(`/turmas/${cohortId}/chamar`, { fila: cohortId });
  expect((await ler(`/turmas/${cohortId}`)).turma.membros.map((m: { user: { nome: string } }) => m.user.nome)).toEqual(["Caio"]);
  expect((await ler("/turmas?situacao=INSCRICOES_ABERTAS")).turmas).toHaveLength(1);
  expect((await pedir("GET", "/turmas/naoexiste")).status).toBe(404);
});

test("curso, avisos e inscrições", async () => {
  const { cursos } = await ler("/cursos");
  const publicar = await pedir("POST", `/cursos/${cursos[0].id}/publicacao`, { publicado: "sim" });
  // Sem lição no banco de teste, a regra da tela recusa; com lição, publica.
  expect(publicar.status).toBe((await banco.lesson.count({ where: { arquivada: false } })) ? 200 : 400);
  await mudar("/avisos", { titulo: "Oi", corpo: "Recado", email: false });
  expect((await ler("/avisos")).enviados[0]).toMatchObject({ titulo: "Oi", lidos: 0 });
  const u = await banco.user.findUniqueOrThrow({ where: { email: "caio@exemplo.test" } });
  const p = await banco.payment.create({ data: { userId: u.id, valorCentavos: 1000, descricao: "Teste", vencimentoEm: new Date(), provedor: "simulado", pixCodigo: "copia" } });
  expect((await ler("/inscricoes")).inscricoes[0].id).toBe(p.id);
  expect((await ler(`/inscricoes/${p.id}`)).podeConferir).toBe(false);
  expect((await mudar(`/inscricoes/${p.id}/conferir`, {}, 400)).error).toMatch(/ambiente atual/);
});
