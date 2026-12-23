import { cache } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@funcode/db";
import { exigirAdmin, exigirInstrutor } from "./guardas";
import { filaDaCidade } from "./vagas";

// Consultas de turma. Quem chama já passou pela guarda.

export const obterTurma = cache((id: string) =>
  prisma.cohort.findUnique({
    where: { id },
    include: {
      instrutor: { select: { nome: true } },
      encontros: { orderBy: { ordem: "asc" }, include: { presencas: { select: { userId: true, situacao: true } } } },
      membros: { orderBy: { user: { nome: "asc" } }, include: { user: { select: { id: true, nome: true, email: true, telefone: true } } } },
    },
  }),
);
export type Turma = NonNullable<Awaited<ReturnType<typeof obterTurma>>>;

/** A turma, só para o admin ou o professor dela. Turma de outro professor responde como se não existisse. */
export async function turmaDoProfessor(id: string) {
  const eu = await exigirInstrutor();
  const turma = await obterTurma(id);
  if (!turma || (eu.papel !== "ADMIN" && turma.instrutorId !== eu.id)) notFound();
  return turma;
}

/** Quem está esperando numa fila, na ordem de chegada. Só para o admin. */
export function fila(chave: string) {
  return prisma.inscricao.findMany({
    where: { fila: chave, listaDeEspera: true },
    orderBy: [{ criadoEm: "asc" }, { id: "asc" }],
    include: { user: { select: { id: true, nome: true, email: true, telefone: true, situacao: true } } },
  });
}
export type NaFila = Awaited<ReturnType<typeof fila>>[number];

/** A turma, só para o admin. Cada aba chama: o layout não roda de novo ao trocar de aba. */
export async function turmaDoAdmin(id: string) {
  await exigirAdmin();
  const turma = await obterTurma(id);
  if (!turma) notFound();
  return turma;
}

export const chaveDaCidade = (turma: { cidade: string | null; uf: string | null }) => (turma.cidade && turma.uf ? filaDaCidade(turma.cidade, turma.uf) : null);

/** Todas as filas com gente, com a turma (ou a cidade) de cada uma. */
export async function todasAsFilas() {
  const [esperando, turmas] = await Promise.all([
    prisma.inscricao.findMany({
      where: { listaDeEspera: true, fila: { not: null } },
      orderBy: [{ criadoEm: "asc" }, { id: "asc" }],
      include: { user: { select: { id: true, nome: true, email: true, telefone: true, situacao: true } } },
    }),
    prisma.cohort.findMany({ where: { situacao: { in: ["RASCUNHO", "INSCRICOES_ABERTAS", "EM_ANDAMENTO", "CANCELADA", "CONCLUIDA"] } }, include: { _count: { select: { membros: true } } }, orderBy: { inicioEm: "asc" } }),
  ]);
  const grupos = new Map<string, NaFila[]>();
  for (const i of esperando) grupos.set(i.fila!, [...(grupos.get(i.fila!) ?? []), i]);
  return [...grupos].map(([chave, pessoas]) => {
    const turma = turmas.find((t) => t.id === chave) ?? null;
    const uf = chave.startsWith("cidade:") ? chave.split(":")[1]! : null;
    const daCidade = uf ? turmas.filter((t) => chaveDaCidade(t) === chave && t.situacao !== "CANCELADA" && t.situacao !== "CONCLUIDA") : [];
    return { chave, pessoas, turma, cidade: uf ? (pessoas[0]!.cidade ?? "") : null, uf, turmasDaCidade: daCidade };
  });
}

/** Os lugares da própria pessoa nas filas, com a posição. Nada sobre quem mais está nelas. */
export async function filasDoAluno(userId: string) {
  const minhas = await prisma.inscricao.findMany({
    where: { userId, listaDeEspera: true, fila: { not: null } },
    orderBy: { criadoEm: "asc" },
    include: { turma: { select: { nome: true } } },
  });
  return Promise.all(
    minhas.map(async (i) => ({
      id: i.id,
      fila: i.fila!,
      nome: i.turma?.nome ?? `${i.cidade}, ${i.fila!.split(":")[1]}`,
      porCidade: !i.turma,
      desde: i.criadoEm,
      posicao:
        1 +
        (await prisma.inscricao.count({
          where: {
            fila: i.fila,
            listaDeEspera: true,
            user: { situacao: "ATIVO" },
            OR: [{ criadoEm: { lt: i.criadoEm } }, { criadoEm: i.criadoEm, id: { lt: i.id } }],
          },
        })),
    })),
  );
}

/** Turmas que o aluno pode ver para entrar na fila: sem sala, link, professor ou colegas. */
export async function turmasAbertas(userId: string) {
  const turmas = await prisma.cohort.findMany({
    where: { situacao: "INSCRICOES_ABERTAS", membros: { none: { userId } } },
    orderBy: [{ inicioEm: "asc" }, { nome: "asc" }],
    select: { id: true, nome: true, modalidade: true, cidade: true, uf: true, inicioEm: true, vagas: true, _count: { select: { membros: true } } },
  });
  return turmas.map(({ vagas, _count, ...t }) => ({ ...t, lotada: vagas !== null && _count.membros >= vagas }));
}
