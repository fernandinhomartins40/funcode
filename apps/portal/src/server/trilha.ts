import { prisma } from "@funcode/db";
import { podeVerCurso, podeVerModulo } from "@/lib/motor-acesso";
import { acessoDoAluno } from "./acesso";

/** Cursos que a pessoa alcança, com as semanas, lições e o que já concluiu. */
export async function trilhaDo(userId: string) {
  const acesso = await acessoDoAluno(userId);
  const cursos = await prisma.course.findMany({
    orderBy: { ordem: "asc" },
    include: {
      modulos: {
        orderBy: { ordem: "asc" },
        include: {
          licoes: {
            where: { arquivada: false },
            orderBy: { ordem: "asc" },
            select: { id: true, titulo: true, tempoEstimado: true, progressos: { where: { enrollment: { userId } }, select: { status: true } } },
          },
        },
      },
    },
  });
  return cursos
    .filter((c) => (c.publicado || acesso.irrestrito) && podeVerCurso(acesso, c.id).permitido)
    .map((c) => ({
      ...c,
      modulos: c.modulos.map((m) => ({
        ...m,
        liberado: podeVerModulo(acesso, c.id, m.id, m.extra).permitido,
        licoes: m.licoes.map((l) => ({ id: l.id, titulo: l.titulo, tempoEstimado: l.tempoEstimado, concluida: l.progressos[0]?.status === "CONCLUIDA" })),
      })),
    }));
}

/** A lição, só se a pessoa puder abri-la. Nulo serve para "não existe" e "não é sua". */
export async function licaoDo(userId: string, lessonId: string) {
  const licao = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: {
      module: { include: { course: true } },
      exercicios: { where: { arquivado: false }, orderBy: { ordem: "asc" } },
      progressos: { where: { enrollment: { userId } }, include: { respostas: { where: { correta: true }, orderBy: { respondidoEm: "asc" } } } },
    },
  });
  if (!licao || licao.arquivada) return null;
  const acesso = await acessoDoAluno(userId);
  const { module: modulo } = licao;
  if (!modulo.course.publicado && !acesso.irrestrito) return null;
  if (!podeVerModulo(acesso, modulo.courseId, modulo.id, modulo.extra).permitido) return null;
  return { ...licao, concluida: licao.progressos[0]?.status === "CONCLUIDA" };
}
