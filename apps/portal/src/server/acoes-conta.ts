"use server";

// Ações da própria pessoa. O dono do dado vem sempre da sessão, nunca do formulário.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { signOut } from "@funcode/auth";
import { anularLinksDeSenha } from "@funcode/auth/recuperacao";
import { conferirSenha, gerarHashSenha } from "@funcode/auth/senha";
import { senhaNova } from "@funcode/auth/validacao";
import { permitir } from "@funcode/auth/limite";
import { prisma } from "@funcode/db";
import { responder, type Retorno } from "./exercicios";
import { exigirSessao } from "./guardas";
import { licaoDo } from "./trilha";
import type { Resultado } from "./tipos";
import { esperarCidade, esperarTurma, type Recusa } from "./vagas";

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
  if (nova.data === dados.get("atual")) return { ok: false, mensagem: "A senha nova precisa ser diferente da atual." };
  const pcs = await prisma.dispositivo.count({ where: { userId: eu.id, revogadoEm: null } });
  // O banco também revoga os computadores conectados (gatilho da migração da ponte).
  await prisma.user.update({
    where: { id: eu.id },
    data: {
      senhaHash: await gerarHashSenha(nova.data),
      precisaTrocarSenha: false,
      sessoes: { deleteMany: { id: { not: eu.sessaoId } } },
      ...anularLinksDeSenha(),
    },
  });
  return { ok: true, mensagem: `Senha trocada. Os outros aparelhos saíram da conta.${pcs ? " Conecte de novo o Codey dos seus computadores." : ""}` };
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

const FILA: Partial<Record<Recusa, string>> = {
  "nao-existe": "Esta turma não está mais com inscrições abertas.",
  "ja-na-turma": "Você já está nesta turma.",
  "com-vaga": "Esta turma ainda tem vaga: não é preciso esperar na lista.",
  "ja-na-fila": "Você já está nesta lista de espera.",
};
const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

/** Entra na fila de uma turma lotada (`cohortId`) ou de uma cidade sem turma (`cidade` e `uf`). */
export async function entrarNaFila(_: Resultado | null, dados: FormData): Promise<Resultado> {
  const eu = await exigirSessao();
  const falha = (mensagem: string) => ({ ok: false, mensagem });
  if (!permitir(`fila:${eu.id}`, 20, 15 * 60_000)) return falha("Muitas tentativas. Aguarde alguns minutos.");
  const pessoa = await prisma.user.findUniqueOrThrow({
    where: { id: eu.id },
    select: { id: true, nome: true, email: true, telefone: true, maioridadeConfirmadaEm: true, situacao: true, papel: true },
  });
  if (pessoa.papel !== "ALUNO" || pessoa.situacao !== "ATIVO") return falha("A lista de espera é só para contas de aluno ativas.");
  if (dados.get("maior") !== "on") return falha("Confirme que você tem 18 anos ou mais.");

  const cohortId = String(dados.get("cohortId") ?? "");
  let r;
  if (cohortId) r = await esperarTurma(prisma, cohortId, pessoa);
  else {
    const cidade = String(dados.get("cidade") ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
    const uf = String(dados.get("uf") ?? "");
    if (cidade.length < 3 || !/\p{L}/u.test(cidade)) return falha("Escreva o nome da cidade.");
    if (!UFS.includes(uf)) return falha("Escolha o estado.");
    r = await esperarCidade(prisma, cidade, uf, pessoa);
  }
  if (!r.ok) return falha(FILA[r.motivo]!);
  revalidatePath("/app", "layout");
  revalidatePath("/admin/turmas", "layout");
  return { ok: true, mensagem: "Pronto: você entrou na lista de espera." };
}

export async function sairDaFila(dados: FormData): Promise<void> {
  const eu = await exigirSessao();
  // O dono vem da sessão: o id de outra pessoa não apaga nada. Quem já pagou não perde o lugar por um clique.
  await prisma.inscricao.deleteMany({ where: { id: String(dados.get("id") ?? ""), userId: eu.id, listaDeEspera: true, pagaEm: null } });
  revalidatePath("/app", "layout");
  revalidatePath("/admin/turmas", "layout");
}
