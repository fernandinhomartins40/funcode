import { cache } from "react";
import { notFound } from "next/navigation";
import { prisma, type Prisma } from "@funcode/db";
import { exigirAdmin, exigirInstrutor } from "./guardas";
import { filaDaCidade, reservaValida } from "./vagas";

// Consultas de turma. Quem chama já passou pela guarda.

export const obterTurma = cache((id: string) =>
  prisma.cohort.findUnique({
    where: { id },
    include: {
      _count: { select: { inscricoes: { where: reservaValida() } } },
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

/** Quem já pagou vem primeiro; depois, a ordem de chegada. A mesma ordem de `chamarProximo`. */
const NA_ORDEM = [{ pagaEm: { sort: "asc", nulls: "last" } }, { criadoEm: "asc" }, { id: "asc" }] satisfies Prisma.InscricaoOrderByWithRelationInput[];

/** Quem está esperando numa fila. Só para o admin. */
export function fila(chave: string) {
  return prisma.inscricao.findMany({
    where: { fila: chave, listaDeEspera: true },
    orderBy: NA_ORDEM,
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
      orderBy: NA_ORDEM,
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
      jaPagou: i.pagaEm !== null,
      posicao:
        1 +
        (await prisma.inscricao.count({
          where: {
            fila: i.fila,
            listaDeEspera: true,
            id: { not: i.id },
            user: { situacao: "ATIVO" },
            ...(i.pagaEm ? { pagaEm: { lt: i.pagaEm } } : { OR: [{ pagaEm: { not: null } }, { criadoEm: { lt: i.criadoEm } }, { criadoEm: i.criadoEm, id: { lt: i.id } }] }),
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
    select: { id: true, nome: true, modalidade: true, cidade: true, uf: true, inicioEm: true, vagas: true, _count: { select: { membros: true, inscricoes: { where: reservaValida() } } } },
  });
  const filas = await prisma.inscricao.groupBy({ by: ["fila"], where: { listaDeEspera: true, fila: { in: turmas.map((t) => t.id) }, user: { situacao: "ATIVO" } }, _count: { _all: true } });
  // Vaga com gente esperando é de quem espera: para quem chega, a turma está cheia.
  return turmas.map(({ vagas, _count, ...t }) => {
    const livres = vagas === null ? null : Math.max(0, vagas - _count.membros - _count.inscricoes);
    return { ...t, livres, lotada: livres === 0 || filas.some((f) => f.fila === t.id) };
  });
}
