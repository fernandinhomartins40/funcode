import { prisma } from "@funcode/db";

// Consultas de turma. Quem chama já passou pela guarda.

export function listarTurmas(instrutorId?: string) {
  return prisma.cohort.findMany({
    where: instrutorId ? { instrutorId } : {},
    orderBy: [{ inicioEm: "desc" }, { criadoEm: "desc" }],
    include: {
      course: { select: { titulo: true } },
      instrutor: { select: { nome: true } },
      _count: { select: { membros: true, encontros: true } },
    },
  });
}

export function obterTurma(id: string) {
  return prisma.cohort.findUnique({
    where: { id },
    include: {
      encontros: { orderBy: { ordem: "asc" }, include: { presencas: { select: { userId: true, situacao: true } } } },
      membros: { orderBy: { entrouEm: "asc" }, include: { user: { select: { id: true, nome: true, email: true, telefone: true } } } },
    },
  });
}
