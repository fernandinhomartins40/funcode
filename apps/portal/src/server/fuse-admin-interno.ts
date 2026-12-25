/**
 * O /admin inteiro para o Fuse Control, em /api/fuse-admin/v1/internal. Quem chama (`fuse-admin.ts`) já conferiu a
 * assinatura e abriu o contexto do admin. As mudanças passam pelas mesmas ações das telas, com as mesmas regras.
 */
import { prisma, type Prisma } from "@funcode/db";
import { paginar, POR_PAGINA } from "@/lib/paginas";
import { hoje, nomeDaAcao, NO_PROVEDOR, PROBLEMA } from "@/lib/texto";
import * as admin from "./acoes-admin";
import { conferirAgora } from "./acoes-pagamento";
import * as turmas from "./acoes-turmas";
import { painelDoAluno } from "./aluno";
import { emailLigado, pagamento } from "./configuracao";
import { contarInscricoes, FILTROS_INSCRICAO, ondeInscricoes, type FiltroInscricao } from "./inscricoes";
import { comAcesso, FILTROS, licoesDoCurso, ondePessoas, visaoGeral, type Filtro } from "./painel";
import { planilhaDeAlunos } from "./relatorios";
import type { Resultado } from "./tipos";
import { chaveDaCidade, fila, filasDoAluno, todasAsFilas, turmaDoAdmin } from "./turmas";

type P = Record<string, string>;
/** Mensagem para quem usa o painel, com o código HTTP. */
export class Recusa extends Error {
  constructor(readonly status: number, mensagem: string) {
    super(mensagem);
  }
}
const naoAchou = (): never => {
  throw new Recusa(404, "Não encontrado.");
};

// ---------- Leitura ----------

const comNome = <T extends { acao: string }>(r: T) => ({ ...r, nome: nomeDaAcao(r.acao) });
const REGISTRO = { id: true, acao: true, resumo: true, atorNome: true, criadoEm: true } satisfies Prisma.AdminAuditLogSelect;
const DE_QUEM = { nome: true, email: true, telefone: true } as const;
/** Pagou por uma turma e não está em nenhuma. A mesma regra da tela de inscrições. */
const semVaga = (p: { status: string; problema: string | null; inscricao: { modalidade: string; cohortId: string | null } | null; user: { membroTurmas: unknown[] } }) =>
  p.status === "PAGO" && !p.problema && !!p.inscricao && (p.inscricao.modalidade !== "ONLINE" || !!p.inscricao.cohortId) && p.user.membroTurmas.length === 0;

async function visao() {
  const v = await visaoGeral();
  return { ...v, atividade: v.atividade.map(comNome) };
}

async function pessoas(_: P, q: URLSearchParams) {
  const termo = q.get("q")?.trim() ?? "";
  const pedido = q.get("filtro") ?? "";
  const filtro = (Object.hasOwn(FILTROS, pedido) ? pedido : "todos") as Filtro;
  const contem = { contains: termo, mode: "insensitive" as const };
  const where: Prisma.UserWhereInput = { AND: [ondePessoas(filtro), termo ? { OR: [{ nome: contem }, { email: contem }] } : {}] };
  const total = await prisma.user.count({ where });
  const pag = paginar(q.get("page") ?? undefined, total);
  const [lista, licoes] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ criadoEm: "desc" }, { id: "asc" }],
      skip: pag.pular,
      take: POR_PAGINA,
      select: {
        id: true, ...DE_QUEM, papel: true, situacao: true, ultimoAcessoEm: true, criadoEm: true,
        membroTurmas: { select: { cohort: { select: { id: true, nome: true } } } },
        matriculas: { select: { _count: { select: { progressos: { where: { status: "CONCLUIDA", lesson: { arquivada: false, module: { extra: false } } } } } } } },
      },
    }),
    licoesDoCurso(),
  ]);
  const ativos = new Set((await prisma.user.findMany({ where: { AND: [comAcesso(), { id: { in: lista.map((p) => p.id) } }] }, select: { id: true } })).map((p) => p.id));
  return {
    total, pagina: pag.pagina, paginas: pag.paginas, licoes, filtros: FILTROS,
    pessoas: lista.map(({ matriculas, membroTurmas, ...p }) => ({ ...p, comAcesso: ativos.has(p.id), turmas: membroTurmas.map((m) => m.cohort), feitas: matriculas.reduce((s, m) => s + m._count.progressos, 0) })),
  };
}

async function pessoa({ id }: P) {
  const p = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true, ...DE_QUEM, papel: true, situacao: true, ultimoAcessoEm: true, criadoEm: true, maioridadeConfirmadaEm: true,
      assinaturas: { orderBy: { criadoEm: "desc" }, select: { id: true, status: true, cicloFimEm: true, semExpiracao: true, plan: { select: { nome: true } } } },
      membroTurmas: { select: { cohort: { select: { id: true, nome: true } } } },
      presencas: { orderBy: { meeting: { data: "desc" } }, take: 6, select: { id: true, situacao: true, meeting: { select: { data: true, ordem: true, titulo: true, cohort: { select: { nome: true } } } } } },
    },
  });
  if (!p) return naoAchou();
  const [lugares, painel, historico, cursos] = await Promise.all([
    filasDoAluno(p.id),
    p.papel === "ALUNO" ? painelDoAluno(p.id) : null,
    prisma.adminAuditLog.findMany({ where: { entidade: "User", entidadeId: id }, orderBy: { criadoEm: "desc" }, take: 8, select: REGISTRO }),
    prisma.course.findMany({ orderBy: { ordem: "asc" }, select: { id: true, titulo: true } }),
  ]);
  return {
    pessoa: p, lugares, cursos, historico: historico.map(comNome),
    progresso: painel && { situacao: painel.situacao, feitas: painel.feitas, total: painel.total, semanas: painel.semanas.filter((s) => s.modulo?.licoes.length).map((s) => ({ numero: s.numero, feitas: s.feitas, total: s.modulo!.licoes.length })) },
  };
}

async function listaDeTurmas(_: P, q: URLSearchParams) {
  const situacao = q.get("situacao");
  const [todas, filas] = await Promise.all([
    prisma.cohort.findMany({
      orderBy: [{ inicioEm: "desc" }, { criadoEm: "desc" }],
      include: {
        instrutor: { select: { nome: true } },
        encontros: { where: { canceladoEm: null, data: { gte: hoje() } }, orderBy: { data: "asc" }, take: 1, select: { data: true, horaInicio: true, horaFim: true } },
        _count: { select: { membros: true, encontros: true } },
      },
    }),
    prisma.inscricao.groupBy({ by: ["fila"], where: { listaDeEspera: true, fila: { not: null } }, _count: { _all: true } }),
  ]);
  return {
    total: todas.length,
    esperando: filas.reduce((s, f) => s + f._count._all, 0),
    turmas: todas.filter((t) => !situacao || t.situacao === situacao).map((t) => ({ ...t, naFila: filas.find((f) => f.fila === t.id)?._count._all ?? 0 })),
  };
}

async function turma({ id }: P) {
  const t = await turmaDoAdmin(id!);
  const cidade = chaveDaCidade(t);
  const [daTurma, daCidade, semTurma] = await Promise.all([
    fila(t.id),
    cidade ? fila(cidade) : [],
    prisma.user.findMany({ where: { AND: [{ papel: "ALUNO" }, comAcesso(), { membroTurmas: { none: {} } }] }, orderBy: { nome: "asc" }, take: 100, select: { email: true, nome: true } }),
  ]);
  return {
    turma: t, daTurma, daCidade, semTurma, chaveDaCidade: cidade,
    livres: t.vagas === null ? null : Math.max(0, t.vagas - t.membros.length - t._count.inscricoes),
    fechada: t.situacao === "CANCELADA" || t.situacao === "CONCLUIDA",
  };
}

/** O que os formulários de turma oferecem para escolher. */
async function opcoes() {
  const [cursos, instrutores] = await Promise.all([
    prisma.course.findMany({ orderBy: { ordem: "asc" }, select: { id: true, titulo: true } }),
    prisma.user.findMany({ where: { papel: { not: "ALUNO" } }, orderBy: { nome: "asc" }, select: { id: true, nome: true, papel: true } }),
  ]);
  return { cursos, instrutores };
}

const FORA_DO_PAGAMENTO = { pixCodigo: true, pixImagem: true } as const;

async function inscricoes(_: P, q: URLSearchParams) {
  const termo = q.get("q")?.trim() ?? "";
  const pedido = q.get("filtro") ?? "";
  const filtro = (Object.hasOwn(FILTROS_INSCRICAO, pedido) ? pedido : "todas") as FiltroInscricao;
  const contem = { contains: termo, mode: "insensitive" as const };
  const where: Prisma.PaymentWhereInput = { AND: [ondeInscricoes(filtro), termo ? { OR: [{ user: { nome: contem } }, { user: { email: contem } }, { inscricao: { cidade: contem } }, { inscricao: { turma: { nome: contem } } }] } : {}] };
  const [contas, total, soma] = await Promise.all([contarInscricoes(), prisma.payment.count({ where }), prisma.payment.aggregate({ _sum: { valorCentavos: true }, where: ondeInscricoes("pagas") })]);
  const pag = paginar(q.get("page") ?? undefined, total);
  const lista = await prisma.payment.findMany({
    where, orderBy: [{ criadoEm: "desc" }, { id: "asc" }], skip: pag.pular, take: POR_PAGINA, omit: FORA_DO_PAGAMENTO,
    include: { user: { select: { id: true, ...DE_QUEM, membroTurmas: { select: { cohortId: true } } } }, inscricao: { include: { turma: { select: { id: true, nome: true } } } } },
  });
  return { ...pagamento(), contas, total, pagina: pag.pagina, paginas: pag.paginas, filtros: FILTROS_INSCRICAO, confirmadoCentavos: soma._sum.valorCentavos ?? 0, inscricoes: lista.map((p) => ({ ...p, semVaga: semVaga(p) })) };
}

async function inscricao({ id }: P) {
  const [p, historico] = await Promise.all([
    prisma.payment.findFirst({
      where: { id, provedor: { not: null } },
      omit: FORA_DO_PAGAMENTO,
      include: { user: { select: { id: true, ...DE_QUEM, membroTurmas: { select: { cohort: { select: { id: true, nome: true } } } } } }, inscricao: { include: { turma: { select: { id: true, nome: true } } } }, assinatura: { select: { status: true, cicloFimEm: true } } },
    }),
    prisma.adminAuditLog.findMany({ where: { entidade: "Payment", entidadeId: id }, orderBy: [{ criadoEm: "desc" }, { id: "desc" }], take: 50, select: REGISTRO }),
  ]);
  if (!p) return naoAchou();
  return {
    pagamento: { ...p, semVaga: semVaga(p) },
    historico: historico.map(comNome),
    noProvedor: p.situacaoProvedor ? (NO_PROVEDOR[p.situacaoProvedor] ?? p.situacaoProvedor) : null,
    alerta: p.problema ? (PROBLEMA[p.problema] ?? "Confira esta cobrança.") : p.status === "CONTESTADO" ? "A compra foi contestada no cartão. O acesso está parado; o lugar na turma continua dela." : null,
    podeConferir: pagamento().modo === p.provedor && !!p.gatewayId,
  };
}

async function cursos() {
  const [lista, alcance, historico] = await Promise.all([
    prisma.course.findMany({
      orderBy: { ordem: "asc" },
      select: {
        id: true, titulo: true, publicado: true,
        modulos: { where: { extra: false }, orderBy: { ordem: "asc" }, select: { id: true, ordem: true, titulo: true, licoes: { where: { arquivada: false }, select: { _count: { select: { exercicios: { where: { arquivado: false } } } } } } } },
      },
    }),
    prisma.user.count({ where: { AND: [{ papel: "ALUNO" }, comAcesso()] } }),
    prisma.adminAuditLog.findMany({ where: { entidade: "Course" }, orderBy: { criadoEm: "desc" }, take: 5, select: REGISTRO }),
  ]);
  return {
    alcance, historico: historico.map(comNome),
    cursos: lista.map((c) => ({ ...c, modulos: c.modulos.map(({ licoes, ...m }) => ({ ...m, licoes: licoes.length, exercicios: licoes.reduce((s, l) => s + l._count.exercicios, 0) })) })),
  };
}

async function avisos() {
  const [paraQuem, enviados, lidos] = await Promise.all([
    prisma.cohort.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true, _count: { select: { membros: true } } } }),
    prisma.notification.groupBy({ by: ["titulo", "autorNome"], where: { assunto: "aviso" }, _count: { _all: true }, _max: { criadoEm: true }, orderBy: { _max: { criadoEm: "desc" } }, take: 8 }),
    prisma.notification.groupBy({ by: ["titulo", "autorNome"], where: { assunto: "aviso", lidoEm: { not: null } }, _count: { _all: true } }),
  ]);
  return {
    emailLigado: emailLigado(), turmas: paraQuem,
    enviados: enviados.map((a) => ({ titulo: a.titulo, autor: a.autorNome, enviadoEm: a._max.criadoEm, total: a._count._all, lidos: lidos.find((l) => l.titulo === a.titulo && l.autorNome === a.autorNome)?._count._all ?? 0 })),
  };
}

async function historico(_: P, q: URLSearchParams) {
  const termo = q.get("q")?.trim() ?? "";
  const tipo = /^[a-z]+$/.test(q.get("tipo") ?? "") ? q.get("tipo") : "";
  const contem = { contains: termo, mode: "insensitive" as const };
  const registros = await prisma.adminAuditLog.findMany({
    where: { ...(tipo && { acao: { startsWith: `${tipo}.` } }), ...(termo && { OR: [{ resumo: contem }, { atorNome: contem }] }) },
    orderBy: { criadoEm: "desc" }, take: 100, select: REGISTRO,
  });
  return { registros: registros.map(comNome) };
}

const LEITURAS: Record<string, (p: P, q: URLSearchParams) => Promise<unknown>> = {
  "/visao": visao,
  "/pessoas": pessoas,
  "/pessoas/:id": pessoa,
  "/alunos.csv": planilhaDeAlunos,
  "/turmas": listaDeTurmas,
  "/turmas/:id": turma,
  "/filas": async () => ({ filas: await todasAsFilas() }),
  "/opcoes": opcoes,
  "/inscricoes": inscricoes,
  "/inscricoes/:id": inscricao,
  "/cursos": cursos,
  "/avisos": avisos,
  "/historico": historico,
};

// ---------- Mudanças: as mesmas ações das telas ----------

type Acao = (dados: FormData) => Promise<Resultado | void>;
const comEstado = (f: (_: null, dados: FormData) => Promise<Resultado>): Acao => (dados) => f(null, dados);

const MUDANCAS: Record<string, Acao> = {
  "/pessoas": comEstado(admin.criarPessoa),
  "/pessoas/:id/senha": comEstado(admin.redefinirSenhaDe),
  "/pessoas/:id/papel": comEstado(admin.definirPapel),
  "/pessoas/:id/situacao": comEstado(admin.alternarSituacao),
  "/pessoas/:id/acessos": comEstado(admin.liberarAcesso),
  "/pessoas/:id/acessos/:assinaturaId/encerrar": admin.encerrarAcesso,
  "/cursos/:courseId/publicacao": comEstado(admin.publicarCurso),
  "/avisos": comEstado(admin.enviarAviso),
  "/turmas": comEstado(turmas.salvarTurma),
  "/turmas/:id": comEstado(turmas.salvarTurma),
  "/turmas/:cohortId/encontros": comEstado(turmas.adicionarEncontro),
  "/turmas/:cohortId/encontros-em-serie": comEstado(turmas.gerarEncontrosEmSerie),
  "/turmas/:cohortId/encontros/:id": comEstado(turmas.editarEncontro),
  "/turmas/:cohortId/encontros/:id/cancelar": turmas.cancelarEncontro,
  "/turmas/:cohortId/encontros/:id/reativar": turmas.reativarEncontro,
  "/turmas/:cohortId/encontros/:id/remover": turmas.removerEncontro,
  "/encontros/:meetingId/chamada": comEstado(turmas.registrarPresenca),
  "/turmas/:cohortId/alunos": comEstado(turmas.adicionarMembro),
  "/turmas/:cohortId/alunos/:userId/remover": turmas.removerMembro,
  "/turmas/:cohortId/chamar": comEstado(turmas.chamarDaFila),
  "/filas/:id/remover": turmas.tirarDaFila,
  "/inscricoes/:id/conferir": comEstado(conferirAgora),
};

/** O corpo JSON como o formulário da tela mandaria. O que está no endereço vale mais que o corpo. */
function formulario(corpo: string, params: P): FormData {
  let dados: unknown;
  try {
    dados = JSON.parse(corpo || "{}");
  } catch {
    throw new Recusa(400, "Corpo não é JSON válido.");
  }
  const f = new FormData();
  for (const [k, v] of Object.entries(Object(dados) as Record<string, unknown>)) {
    if (v === null || v === undefined || v === false) continue;
    if (typeof v === "object") throw new Recusa(400, `O campo ${k} não é aceito.`);
    f.set(k, v === true ? "on" : String(v));
  }
  for (const [k, v] of Object.entries(params)) f.set(k, v);
  return f;
}

function achar<T>(mapa: Record<string, T>, rota: string): { valor: T; params: P } {
  for (const [modelo, valor] of Object.entries(mapa)) {
    const nomes = [...modelo.matchAll(/:(\w+)/g)].map((m) => m[1]!);
    const m = new RegExp(`^${modelo.replace(".", "\\.").replace(/:\w+/g, "([\\w-]+)")}$`).exec(rota);
    if (m) return { valor, params: Object.fromEntries(nomes.map((n, i) => [n, m[i + 1]!])) };
  }
  return naoAchou();
}

export async function rotearInterno(metodo: string, rota: string, q: URLSearchParams, corpo: string): Promise<unknown> {
  try {
    if (metodo === "GET") {
      const { valor, params } = achar(LEITURAS, rota);
      return await valor(params, q);
    }
    const { valor, params } = achar(MUDANCAS, rota);
    // Turma nova: um "id" no corpo não pode virar edição de outra.
    const dados = formulario(corpo, params);
    if (rota === "/turmas") dados.delete("id");
    const r = await valor(dados);
    if (r && !r.ok) throw new Recusa(400, r.mensagem);
    return r ?? { ok: true, mensagem: "Feito." };
  } catch (e) {
    // `notFound()` das consultas e registro que não existe mais.
    const { digest, code } = e as { digest?: string; code?: string };
    if (digest?.startsWith("NEXT_HTTP_ERROR_FALLBACK;404") || code === "P2025") naoAchou();
    throw e;
  }
}
