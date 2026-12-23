"use server";

// Ações da própria pessoa. O dono do dado vem sempre da sessão, nunca do formulário.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { signOut } from "@funcode/auth";
import { conferirSenha, gerarHashSenha } from "@funcode/auth/senha";
import { senhaNova } from "@funcode/auth/validacao";
import { permitir } from "@funcode/auth/limite";
import { prisma } from "@funcode/db";
import { responder, type Retorno } from "./exercicios";
import { exigirSessao } from "./guardas";
import { licaoDo } from "./trilha";
import type { Resultado } from "./tipos";

export async function sair(): Promise<void> {
  await exigirSessao({ permitirSenhaProvisoria: true });
  await signOut({ redirect: false });
  redirect("/entrar");
}

export async function salvarDados(_: Resultado | null, dados: FormData): Promise<Resultado> {
  const eu = await exigirSessao();
  const nome = String(dados.get("nome") ?? "").trim().slice(0, 120);
  if (nome.length < 3) return { ok: false, mensagem: "Informe o seu nome." };
  const telefone = String(dados.get("telefone") ?? "").trim().slice(0, 30) || null;
  await prisma.user.update({ where: { id: eu.id }, data: { nome, telefone } });
  revalidatePath("/app/perfil");
  return { ok: true, mensagem: "Dados salvos." };
}

/** Troca a senha e derruba as outras sessões. */
export async function trocarSenha(_: Resultado | null, dados: FormData): Promise<Resultado> {
  const eu = await exigirSessao({ permitirSenhaProvisoria: true });
  if (!permitir(`trocar:${eu.id}`, 10, 15 * 60_000)) return { ok: false, mensagem: "Muitas tentativas. Aguarde alguns minutos." };
  const nova = senhaNova.safeParse(dados.get("nova"));
  if (!nova.success) return { ok: false, mensagem: nova.error.issues[0]!.message };
  if (nova.data !== dados.get("confirmar")) return { ok: false, mensagem: "As senhas não são iguais." };
  const usuario = await prisma.user.findUniqueOrThrow({ where: { id: eu.id } });
  if (!(await conferirSenha(String(dados.get("atual") ?? ""), usuario.senhaHash))) {
    return { ok: false, mensagem: "A senha atual não confere." };
  }
  await prisma.user.update({
    where: { id: eu.id },
    data: {
      senhaHash: await gerarHashSenha(nova.data),
      precisaTrocarSenha: false,
      sessoes: { deleteMany: { id: { not: eu.sessaoId } } },
    },
  });
  return { ok: true, mensagem: "Senha trocada. Os outros aparelhos saíram da conta." };
}

export async function marcarComoLidas(): Promise<void> {
  const eu = await exigirSessao();
  await prisma.notification.updateMany({ where: { userId: eu.id, lidoEm: null }, data: { lidoEm: new Date() } });
  revalidatePath("/app/notificacoes");
}

/** A pessoa vem sempre da sessão. O resto é conferido em `responder`. */
export async function responderExercicio(licaoId: string, exercicioId: string, resposta: unknown): Promise<Retorno> {
  const eu = await exigirSessao();
  if (!permitir(`exercicio:${eu.id}`, 60, 60_000)) return { ok: false, mensagem: "Muitas tentativas. Aguarde um minuto." };
  return responder(eu.id, String(licaoId), String(exercicioId), resposta);
}

export async function concluirLicao(dados: FormData): Promise<void> {
  const eu = await exigirSessao();
  const licao = await licaoDo(eu.id, String(dados.get("id") ?? ""));
  if (!licao) return;
  const courseId = licao.module.courseId;
  const matricula = await prisma.enrollment.upsert({
    where: { userId_courseId: { userId: eu.id, courseId } },
    update: {},
    create: { userId: eu.id, courseId },
  });
  await prisma.lessonProgress.upsert({
    where: { enrollmentId_lessonId: { enrollmentId: matricula.id, lessonId: licao.id } },
    update: { status: "CONCLUIDA", concluidoEm: new Date() },
    create: { enrollmentId: matricula.id, lessonId: licao.id, status: "CONCLUIDA", concluidoEm: new Date() },
  });
  const [total, feitas] = await Promise.all([
    prisma.lesson.count({ where: { arquivada: false, module: { courseId, extra: false } } }),
    prisma.lessonProgress.count({ where: { enrollmentId: matricula.id, status: "CONCLUIDA", lesson: { arquivada: false, module: { extra: false } } } }),
  ]);
  const progressoPct = total ? Math.round((feitas / total) * 100) : 0;
  await prisma.enrollment.update({
    where: { id: matricula.id },
    data: { progressoPct, concluidoEm: progressoPct === 100 ? new Date() : null },
  });
  revalidatePath("/app", "layout");
}
