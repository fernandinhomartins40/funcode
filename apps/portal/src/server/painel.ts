import { prisma, type Prisma } from "@funcode/db";
import { hoje } from "@/lib/texto";
import { contarInscricoes } from "./inscricoes";
import { reservaValida } from "./vagas";

// Consultas do admin. Quem chama já passou pela guarda.

const DIA = 86_400_000;

/** Acesso valendo agora. Mesma regra de `lib/motor-acesso`, escrita como filtro do banco. */
export function comAcesso(agora = new Date()): Prisma.UserWhereInput {
  return {
    situacao: "ATIVO",
    assinaturas: { some: { status: { in: ["ATIVA", "CANCELADA", "INADIMPLENTE"] }, OR: [{ semExpiracao: true }, { cicloFimEm: { gte: agora } }] } },
  };
}

export const FILTROS = {
  todos: "Todos",
  alunos: "Alunos",
  "sem-acesso": "Sem acesso",
  "sem-entrar": "Sem entrar há 7 dias",
  parados: "Sem lição há 7 dias",
  "sem-turma": "Sem turma",
  suspensos: "Suspensos",
  equipe: "Equipe",
} as const;
export type Filtro = keyof typeof FILTROS;

export function ondePessoas(filtro: Filtro): Prisma.UserWhereInput {
  const semana = new Date(Date.now() - 7 * DIA);
  const aluno: Prisma.UserWhereInput = { papel: "ALUNO" };
  const comAcessoAluno = (mais: Prisma.UserWhereInput): Prisma.UserWhereInput => ({ AND: [aluno, comAcesso(), mais] });
  switch (filtro) {
    case "alunos":
      return aluno;
    case "equipe":
      return { papel: { not: "ALUNO" } };
    case "suspensos":
      return { situacao: "SUSPENSO" };
    case "sem-acesso":
      return { AND: [aluno, { situacao: "ATIVO" }, { NOT: comAcesso() }] };
    case "sem-entrar":
      return comAcessoAluno({ OR: [{ ultimoAcessoEm: null }, { ultimoAcessoEm: { lt: semana } }] });
    case "parados":
      // Entrou na semana, ainda tem o que fazer e não concluiu nada nela.
      return comAcessoAluno({
        ultimoAcessoEm: { gte: semana },
        matriculas: { none: { OR: [{ concluidoEm: { not: null } }, { progressos: { some: { concluidoEm: { gte: semana } } } }] } },
      });
    case "sem-turma":
      return comAcessoAluno({ membroTurmas: { none: {} } });
    default:
      return {};
  }
}

export const licoesDoCurso = () => prisma.lesson.count({ where: { arquivada: false, module: { extra: false } } });

export async function visaoGeral() {
  const agora = new Date();
  const semana = new Date(Date.now() - 7 * DIA);
  const [alunos, novos, ativos, entraram, semAcesso, semEntrar, parados, semTurma, turmas, encontros, atividade, licoes, cadastros, modulos, filas, cursoFechado, inscricoes] = await Promise.all([
    prisma.user.count({ where: { papel: "ALUNO" } }),
    prisma.user.count({ where: { papel: "ALUNO", criadoEm: { gte: semana } } }),
    prisma.user.count({ where: { AND: [{ papel: "ALUNO" }, comAcesso(agora)] } }),
    prisma.user.count({ where: { papel: "ALUNO", ultimoAcessoEm: { gte: semana } } }),
    prisma.user.count({ where: ondePessoas("sem-acesso") }),
    prisma.user.count({ where: ondePessoas("sem-entrar") }),
    prisma.user.count({ where: ondePessoas("parados") }),
    prisma.user.count({ where: ondePessoas("sem-turma") }),
    prisma.cohort.findMany({
      where: { situacao: { in: ["INSCRICOES_ABERTAS", "EM_ANDAMENTO", "RASCUNHO"] } },
      orderBy: [{ inicioEm: "asc" }, { nome: "asc" }],
      include: { instrutor: { select: { nome: true } }, _count: { select: { membros: true, encontros: true, inscricoes: { where: reservaValida() } } } },
    }),
    prisma.cohortMeeting.findMany({
      where: { canceladoEm: null, data: { gte: hoje() }, cohort: { situacao: { not: "CANCELADA" } } },
      orderBy: [{ data: "asc" }, { horaInicio: "asc" }],
      take: 5,
      include: { cohort: { select: { id: true, nome: true, instrutor: { select: { nome: true } }, _count: { select: { membros: true } } } } },
    }),
    prisma.adminAuditLog.findMany({ orderBy: { criadoEm: "desc" }, take: 7 }),
    licoesDoCurso(),
    prisma.user.findMany({ where: { papel: "ALUNO", criadoEm: { gte: new Date(Date.now() - 56 * DIA) } }, select: { criadoEm: true } }),
    prisma.module.findMany({
      where: { extra: false, licoes: { some: { arquivada: false } } },
      orderBy: { ordem: "asc" },
      select: { id: true, ordem: true, titulo: true, licoes: { where: { arquivada: false }, select: { progressos: { where: { status: "CONCLUIDA", enrollment: { user: { papel: "ALUNO" } } }, select: { enrollmentId: true } } } } },
    }),
    prisma.inscricao.groupBy({ by: ["fila"], where: { listaDeEspera: true, fila: { not: null } }, _count: { _all: true } }),
    prisma.course.count({ where: { publicado: false, modulos: { some: { licoes: { some: { arquivada: false } } } } } }),
    contarInscricoes(),
  ]);
  const esperando = filas.reduce((s, f) => s + f._count._all, 0);
  // Turmas com vaga e gente na própria fila: dá para chamar agora.
  const paraChamar = turmas.filter((t) => filas.some((f) => f.fila === t.id) && (t.vagas === null || t._count.membros + t._count.inscricoes < t.vagas));
  // Quantos concluíram todas as lições de cada semana.
  const semanas = modulos.map((m) => {
    const porAluno = new Map<string, number>();
    for (const l of m.licoes) for (const p of l.progressos) porAluno.set(p.enrollmentId, (porAluno.get(p.enrollmentId) ?? 0) + 1);
    return { id: m.id, ordem: m.ordem, titulo: m.titulo, concluiram: [...porAluno.values()].filter((n) => n === m.licoes.length).length };
  });
  // Contas novas em cada uma das últimas 8 semanas, da mais antiga para a atual.
  const porSemana = Array.from({ length: 8 }, (_, i) => {
    const ate = Date.now() - (7 - i) * 7 * DIA;
    return { inicio: new Date(ate - 7 * DIA), quantos: cadastros.filter((c) => c.criadoEm.getTime() > ate - 7 * DIA && c.criadoEm.getTime() <= ate).length };
  });
  return { alunos, novos, ativos, entraram, semAcesso, semEntrar, parados, semTurma, turmas, encontros, atividade, licoes, semanas, porSemana, esperando, paraChamar, cursoFechado, inscricoes };
}
