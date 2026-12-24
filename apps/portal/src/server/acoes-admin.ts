"use server";

// Tudo que é exportado aqui é uma rota pública: cada função começa pela guarda.

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { anularLinksDeSenha } from "@funcode/auth/recuperacao";
import { gerarHashSenha } from "@funcode/auth/senha";
import { email as emailValido } from "@funcode/auth/validacao";
import { prisma, type Papel } from "@funcode/db";
import { registrarAcao } from "./auditoria";
import { exigirAdmin } from "./guardas";
import { notificar } from "./notificacoes";
import type { Resultado } from "./tipos";
import { PAPEL, plural } from "@/lib/texto";

const PAPEIS: Papel[] = ["ALUNO", "INSTRUTOR", "ADMIN"];
const falha = (mensagem: string): Resultado => ({ ok: false, mensagem });
const provisoria = () => randomBytes(9).toString("base64url");

function atualizar(id?: string) {
  revalidatePath("/admin/alunos");
  if (id) revalidatePath(`/admin/alunos/${id}`);
}

export async function criarPessoa(_: Resultado | null, dados: FormData): Promise<Resultado> {
  const ator = await exigirAdmin();
  const nome = String(dados.get("nome") ?? "").trim().slice(0, 120);
  const email = emailValido.safeParse(dados.get("email"));
  const papel = PAPEIS.find((p) => p === dados.get("papel")) ?? "ALUNO";
  if (nome.length < 3 || !email.success) return falha("Informe nome e e-mail válidos.");
  if (await prisma.user.findUnique({ where: { email: email.data } })) return falha("Já existe uma conta com este e-mail.");
  const senha = provisoria();
  const nova = await prisma.user.create({
    data: { nome, email: email.data, papel, senhaHash: await gerarHashSenha(senha), precisaTrocarSenha: true },
  });
  await registrarAcao(ator, { acao: "conta.criada", entidade: "User", entidadeId: nova.id, resumo: `${nome} (${PAPEL[papel]})` });
  atualizar();
  return { ok: true, mensagem: `Conta criada. Senha provisória, mostrada só agora: ${senha}` };
}

export async function redefinirSenhaDe(_: Resultado | null, dados: FormData): Promise<Resultado> {
  const ator = await exigirAdmin();
  const id = String(dados.get("id") ?? "");
  if (id === ator.id) return falha("Troque a sua senha no seu perfil.");
  const senha = provisoria();
  const pessoa = await prisma.user.update({
    where: { id },
    data: { senhaHash: await gerarHashSenha(senha), precisaTrocarSenha: true, sessoes: { deleteMany: {} }, ...anularLinksDeSenha() },
  });
  await registrarAcao(ator, { acao: "conta.senha.redefinida", entidade: "User", entidadeId: id, resumo: pessoa.nome });
  atualizar(id);
  return { ok: true, mensagem: `Senha provisória, mostrada só agora: ${senha}` };
}

export async function definirPapel(_: Resultado | null, dados: FormData): Promise<Resultado> {
  const ator = await exigirAdmin();
  const id = String(dados.get("id") ?? "");
  const papel = PAPEIS.find((p) => p === dados.get("papel"));
  if (!papel) return falha("Papel inválido.");
  if (id === ator.id) return falha("Você não pode mudar o próprio papel.");
  const pessoa = await prisma.user.update({ where: { id }, data: { papel } });
  await registrarAcao(ator, { acao: "conta.papel.alterado", entidade: "User", entidadeId: id, resumo: `${pessoa.nome}: ${PAPEL[papel]}` });
  atualizar(id);
  return { ok: true, mensagem: "Papel alterado." };
}

export async function alternarSituacao(_: Resultado | null, dados: FormData): Promise<Resultado> {
  const ator = await exigirAdmin();
  const id = String(dados.get("id") ?? "");
  if (id === ator.id) return falha("Você não pode suspender a própria conta.");
  const situacao = dados.get("situacao") === "SUSPENSO" ? "SUSPENSO" : "ATIVO";
  const pessoa = await prisma.user.update({ where: { id }, data: { situacao } });
  await registrarAcao(ator, { acao: "conta.situacao.alterada", entidade: "User", entidadeId: id, resumo: `${pessoa.nome}: ${situacao === "SUSPENSO" ? "suspenso" : "ativo"}` });
  atualizar(id);
  return { ok: true, mensagem: situacao === "SUSPENSO" ? "Acesso suspenso." : "Acesso reativado." };
}

/** Acesso de 1 ano a um curso, sem cobrança. A compra tem caminho próprio, em `compras`. */
export async function liberarAcesso(_: Resultado | null, dados: FormData): Promise<Resultado> {
  const ator = await exigirAdmin();
  const userId = String(dados.get("id") ?? "");
  const curso = await prisma.course.findUnique({ where: { id: String(dados.get("courseId") ?? "") } });
  const pessoa = await prisma.user.findUnique({ where: { id: userId } });
  if (!curso || !pessoa) return falha("Escolha o curso.");

  const plano = await prisma.plan.upsert({
    where: { slug: `cortesia-${curso.slug}` },
    update: {},
    create: { slug: `cortesia-${curso.slug}`, nome: `${curso.titulo} (cortesia)`, precoCentavos: 0, diasAcesso: 365, ativo: false, cursos: { create: { courseId: curso.id } } },
  });
  const cicloFimEm = new Date(Date.now() + 365 * 86_400_000);
  const atual = await prisma.subscription.findFirst({ where: { userId, planId: plano.id } });
  const campos = { status: "ATIVA" as const, cicloFimEm, canceladoEm: null };
  if (atual) await prisma.subscription.update({ where: { id: atual.id }, data: campos });
  else {
    await prisma.subscription.create({
      data: { ...campos, userId, planId: plano.id, precoCentavos: 0, periodicidade: "UNICA", concedidaManualmente: true },
    });
  }
  await prisma.enrollment.upsert({
    where: { userId_courseId: { userId, courseId: curso.id } },
    update: {},
    create: { userId, courseId: curso.id },
  });
  await registrarAcao(ator, { acao: "acesso.liberado", entidade: "User", entidadeId: userId, resumo: `${pessoa.nome}: ${curso.titulo} por 1 ano` });
  atualizar(userId);
  return { ok: true, mensagem: "Acesso liberado por 1 ano." };
}

export async function encerrarAcesso(dados: FormData): Promise<void> {
  const ator = await exigirAdmin();
  const userId = String(dados.get("id") ?? "");
  await prisma.subscription.updateMany({
    where: { id: String(dados.get("assinaturaId") ?? ""), userId },
    data: { status: "EXPIRADA", canceladoEm: new Date() },
  });
  await registrarAcao(ator, { acao: "acesso.encerrado", entidade: "User", entidadeId: userId, resumo: "Acesso encerrado" });
  atualizar(userId);
}

/** Mostra o curso aos alunos com acesso, ou volta para rascunho. O progresso não muda. */
export async function publicarCurso(_: Resultado | null, dados: FormData): Promise<Resultado> {
  const ator = await exigirAdmin();
  const publicado = dados.get("publicado") === "sim";
  const curso = await prisma.course.findUnique({ where: { id: String(dados.get("courseId") ?? "") } });
  if (!curso) return falha("Curso não encontrado.");
  if (publicado && !(await prisma.lesson.count({ where: { arquivada: false, module: { courseId: curso.id } } }))) {
    return falha("Este curso ainda não tem lição nenhuma: não há o que mostrar ao aluno.");
  }
  // Só grava (e registra) se mudou: dois cliques não viram duas linhas no histórico.
  const { count } = await prisma.course.updateMany({ where: { id: curso.id, publicado: !publicado }, data: { publicado } });
  if (count) {
    await registrarAcao(ator, { acao: publicado ? "curso.publicado" : "curso.despublicado", entidade: "Course", entidadeId: curso.id, resumo: curso.titulo });
    revalidatePath("/", "layout");
  }
  return { ok: true, mensagem: publicado ? "Curso publicado." : "Curso voltou para rascunho." };
}

export async function enviarAviso(_: Resultado | null, dados: FormData): Promise<Resultado> {
  const ator = await exigirAdmin();
  const titulo = String(dados.get("titulo") ?? "").trim().slice(0, 120);
  const corpo = String(dados.get("corpo") ?? "").trim().slice(0, 2000);
  const cohortId = String(dados.get("cohortId") ?? "");
  if (!titulo || !corpo) return falha("Escreva o título e a mensagem.");
  const pessoas = await prisma.user.findMany({
    where: cohortId ? { membroTurmas: { some: { cohortId } } } : { papel: "ALUNO" },
    select: { id: true },
  });
  const porEmail = dados.get("email") === "on";
  for (const p of pessoas) {
    await notificar({ userId: p.id, assunto: "aviso", titulo, corpo, porEmail, autorNome: ator.nome, link: "/app/notificacoes" });
  }
  await registrarAcao(ator, { acao: "aviso.enviado", entidade: "Notification", resumo: `${titulo} (${pessoas.length})` });
  revalidatePath("/admin/avisos");
  return { ok: true, mensagem: `Aviso registrado para ${plural(pessoas.length, "pessoa", "pessoas")}.` };
}
