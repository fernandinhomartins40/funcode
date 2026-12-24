import { papelAtivo } from "@funcode/auth/permissao";
import { prisma } from "@funcode/db";
import { calcularAcesso } from "@/lib/motor-acesso";

/** O que a pessoa pode abrir agora, a partir do banco. A regra está em `lib/motor-acesso`. */
export async function acessoDoAluno(userId: string) {
  const u = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      papel: true,
      situacao: true,
      modulosExtras: { select: { moduleId: true } },
      assinaturas: {
        include: { plan: { include: { cursos: { include: { modulos: true } } } } },
      },
    },
  });
  return calcularAcesso({
    // Professor ou admin suspenso não revisa conteúdo: vale a mesma suspensão do aluno.
    papel: papelAtivo(u),
    situacao: u.situacao,
    modulosExtras: u.modulosExtras.map((m) => m.moduleId),
    assinaturas: u.assinaturas.map((a) => ({
      id: a.id,
      status: a.status,
      cicloFimEm: a.cicloFimEm,
      semExpiracao: a.semExpiracao,
      plano: {
        id: a.plan.id,
        nome: a.plan.nome,
        cursos: a.plan.cursos.map((c) => ({
          courseId: c.courseId,
          abrangencia: c.abrangencia,
          moduleIds: c.modulos.map((m) => m.moduleId),
        })),
      },
    })),
  });
}
