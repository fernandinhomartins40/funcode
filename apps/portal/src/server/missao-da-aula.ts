// A missão da aula: o professor abre, o Codey de cada aluno mostra um convite, e o aluno decide.
// Quem alcança o quê está só aqui. Do aluno para o professor vão a missão, o passo e a situação, e mais nada:
// o nome do projeto, o do computador e os links não são lidos por estas consultas.
import type { AulaParaOCodey, ConviteDaAula, DoCodeyParaAula, Missao } from "@funcode/contratos";
import { Prisma, prisma } from "@funcode/db";
import type { AlunoNaMissao, MissaoDoAluno, PainelDaMissao } from "@/components/aula/tipos";
import { PARADO_MIN, VENCE_MS } from "@/lib/aula";

export const viva = (encontroId: string, sessao: string) => ({ id: sessao, meetingId: encontroId, ...noAr() });
const noAr = () => ({ encerradaEm: null, iniciadaEm: { gt: new Date(Date.now() - VENCE_MS) } });

/** Da turma do encontro, com a conta ativa e a senha já trocada. Ex-membro não tem mais a linha. */
const daTurma = (userId: string) => ({ cohort: { membros: { some: { userId, user: { situacao: "ATIVO", precisaTrocarSenha: false } } } } }) satisfies Prisma.CohortMeetingWhereInput;
/** A regra de quem recebe: missão aberta, aula no ar e pessoa da turma. Vale para o convite, a resposta e a ajuda. */
const abertaPara = (userId: string, encontroId?: string) =>
  ({ fechadaEm: null, sessao: { ...noAr(), ...(encontroId && { meetingId: encontroId }), meeting: daTurma(userId) } }) satisfies Prisma.MissaoDaAulaWhereInput;

const ABERTO = { atendidoEm: null, canceladoEm: null };
const passosDe = (conteudo: Prisma.JsonValue) => (conteudo as unknown as Missao).passos.length;

// ---------- Professor ----------

/** Abre a missão do slide em que a aula está e fecha a que estava aberta. Repetir não muda nada. */
export async function abrirMissao(encontroId: string, sessao: string, passo: number, missaoId: string | undefined): Promise<"ok" | "sem-missao"> {
  if (!missaoId) return "ok";
  return prisma.$transaction(async (tx) => {
    // A linha da aula é travada: dois cliques abrem uma vez, e encerrar a aula espera ou vence.
    await tx.$queryRaw`SELECT id FROM live_sessions WHERE id = ${sessao} FOR UPDATE`;
    if (!(await tx.liveSession.count({ where: { ...viva(encontroId, sessao), passoAtual: passo } }))) return "ok";
    const missao = await tx.missao.findFirst({ where: { id: missaoId, arquivada: false }, select: { versao: true } });
    if (!missao) return "sem-missao";
    const onde = { liveSessionId: sessao, missaoId };
    if (await tx.missaoDaAula.count({ where: { ...onde, fechadaEm: null } })) return "ok";
    await fecharMissoes(tx, { id: sessao });
    await tx.missaoDaAula.upsert({
      where: { liveSessionId_missaoId: onde },
      create: { ...onde, versao: missao.versao },
      update: { versao: missao.versao, abertaEm: new Date(), fechadaEm: null },
    });
    return "ok";
  });
}

/** Fecha as missões abertas e, depois delas, os pedidos: um pedido que entrou no último instante também fecha. */
export async function fecharMissoes(tx: Prisma.TransactionClient, sessao: Prisma.LiveSessionWhereInput) {
  const agora = new Date();
  await tx.missaoDaAula.updateMany({ where: { fechadaEm: null, sessao }, data: { fechadaEm: agora } });
  await tx.pedidoAjuda.updateMany({ where: { ...ABERTO, missaoDaAula: { sessao, fechadaEm: { not: null } } }, data: { canceladoEm: agora } });
}

export const fecharMissao = (encontroId: string, sessao: string) => prisma.$transaction((tx) => fecharMissoes(tx, viva(encontroId, sessao)));

export async function atenderPedido(encontroId: string, sessao: string, pedido: string) {
  await prisma.pedidoAjuda.updateMany({ where: { id: pedido, ...ABERTO, missaoDaAula: { sessao: viva(encontroId, sessao) } }, data: { atendidoEm: new Date() } });
}

type Andamento = { passo: number; terminou: boolean; ultimo: Date };

/**
 * Em que passo cada pessoa está, pelos passos que o Codey já manda. Com a missão em mais de um projeto, vale o que ela
 * mexeu por último. O nome do projeto não é lido. `iniciadoEm` é a hora em que o passo chegou aqui: não depende do
 * relógio do computador do aluno, que pode estar errado.
 */
async function andamentos(missaoId: string, total: number, pessoas: string[]): Promise<Map<string, Andamento>> {
  const linhas = await prisma.progressoMissao.findMany({
    where: { missaoId, userId: { in: pessoas }, feitoEm: { not: null } },
    select: { userId: true, projetoId: true, versao: true, passo: true, iniciadoEm: true },
    orderBy: { iniciadoEm: "desc" },
  });
  const porPessoa = new Map<string, { onde: string; feitos: Set<number>; ultimo: Date }>();
  for (const l of linhas) {
    const onde = `${l.projetoId}:${l.versao}`;
    const p = porPessoa.get(l.userId);
    if (!p) porPessoa.set(l.userId, { onde, feitos: new Set([l.passo]), ultimo: l.iniciadoEm });
    else if (p.onde === onde) p.feitos.add(l.passo);
  }
  return new Map(
    [...porPessoa].map(([id, { feitos, ultimo }]) => {
      const falta = Array.from({ length: total }, (_, i) => i + 1).find((n) => !feitos.has(n));
      return [id, { passo: falta ?? total, terminou: !falta, ultimo }];
    }),
  );
}

/** A missão aberta, ou a última que foi: quem recebeu, em que passo está, quem terminou, recusou ou travou. */
export async function painelDaMissao(sessao: string): Promise<PainelDaMissao | null> {
  const m = await prisma.missaoDaAula.findFirst({
    where: { liveSessionId: sessao },
    // Aberta primeiro; senão, a que fechou por último.
    orderBy: [{ fechadaEm: { sort: "desc", nulls: "first" } }],
    select: {
      id: true,
      missaoId: true,
      abertaEm: true,
      fechadaEm: true,
      missao: { select: { conteudo: true } },
      convites: { select: { userId: true, resposta: true, respondidoEm: true } },
      pedidos: { where: ABERTO, select: { id: true, userId: true, passo: true, abertoEm: true } },
      sessao: { select: { meeting: { select: { cohort: { select: { membros: { where: { user: { situacao: "ATIVO" } }, select: { user: { select: { id: true, nome: true } } } } } } } } } },
    },
  });
  if (!m) return null;
  const total = passosDe(m.missao.conteudo);
  const membros = (m.sessao.meeting?.cohort.membros ?? []).map((x) => x.user);
  const feitos = await andamentos(m.missaoId, total, membros.map((u) => u.id));
  const agora = Date.now();
  const minutos = (d: Date) => Math.max(0, Math.floor((agora - d.getTime()) / 60_000));

  const alunos = membros.map((u): AlunoNaMissao => {
    const convite = m.convites.find((c) => c.userId === u.id);
    const pedido = m.pedidos.find((p) => p.userId === u.id);
    const f = feitos.get(u.id);
    // Quem já tinha terminado e clicou em Começar abre a missão de novo, em outro projeto: volta ao passo 1.
    const refaz = !!f?.terminou && convite?.resposta === "comecou" && convite.respondidoEm! > f.ultimo;
    // Quem já estava na missão por conta própria também conta como fazendo.
    const fazendo = convite?.resposta === "comecou" || (!!f && f.ultimo > m.abertaEm);
    const situacao = f?.terminou && !refaz ? "terminou" : fazendo ? "fazendo" : convite?.resposta === "recusou" ? "recusou" : convite ? "convite" : "sem-codey";
    const desde = new Date(Math.max(f?.ultimo.getTime() ?? 0, convite?.respondidoEm?.getTime() ?? 0, m.abertaEm.getTime()));
    const parado = situacao === "fazendo" && !m.fechadaEm && minutos(desde) >= PARADO_MIN ? minutos(desde) : null;
    return {
      nome: u.nome,
      situacao,
      passo: situacao === "fazendo" ? (refaz ? 1 : (f?.passo ?? 1)) : null,
      parado,
      ajuda: pedido ? { id: pedido.id, passo: pedido.passo, ha: minutos(pedido.abertoEm) } : null,
    };
  });
  // Quem precisa do professor vem primeiro: o pedido mais antigo, depois quem está parado há mais tempo.
  const peso = (a: AlunoNaMissao) => (a.ajuda ? 1e6 + a.ajuda.ha : a.parado !== null ? 1e3 + Math.min(a.parado, 9e5) : -["fazendo", "convite", "sem-codey", "recusou", "terminou"].indexOf(a.situacao));
  alunos.sort((a, b) => peso(b) - peso(a) || a.nome.localeCompare(b.nome, "pt-BR"));
  return { id: m.id, missao: m.missaoId, titulo: (m.missao.conteudo as unknown as Missao).titulo, total, aberta: !m.fechadaEm, alunos };
}

// ---------- Aluno ----------

const ajudaDe = (p: { passo: number; atendidoEm: Date | null } | undefined): ConviteDaAula["ajuda"] => (p ? { passo: p.passo, situacao: p.atendidoEm ? "atendida" : "aberta" } : null);
const MEU = (userId: string) => ({
  convites: { where: { userId }, select: { resposta: true, respondidoEm: true } },
  pedidos: { where: { userId, canceladoEm: null }, orderBy: { abertoEm: "desc" }, take: 1, select: { passo: true, atendidoEm: true } },
}) satisfies Prisma.MissaoDaAulaSelect;

/** O que o Codey de uma pessoa pode saber da aula dela. Entregar o convite deixa a marca de que chegou. */
export async function aulaDoCodey(userId: string): Promise<AulaParaOCodey> {
  const m = await prisma.missaoDaAula.findFirst({ where: abertaPara(userId), orderBy: [{ abertaEm: "desc" }, { id: "desc" }], select: { id: true, missaoId: true, versao: true, ...MEU(userId) } });
  if (!m) return { versao: 1, tipo: "aula", aula: (await prisma.liveSession.count({ where: { ...noAr(), meeting: daTurma(userId) }, take: 1 })) > 0, convite: null };
  if (!m.convites.length) await prisma.conviteMissao.createMany({ data: { missaoDaAulaId: m.id, userId }, skipDuplicates: true });
  return {
    versao: 1,
    tipo: "aula",
    aula: true,
    convite: { id: m.id, missao: { id: m.missaoId, versao: m.versao }, resposta: (m.convites[0]?.resposta ?? null) as ConviteDaAula["resposta"], ajuda: ajudaDe(m.pedidos[0]) },
  };
}

/** A mesma missão no celular do aluno, dentro da aula. */
export async function missaoDoAluno(userId: string, encontroId: string): Promise<MissaoDoAluno | null> {
  const m = await prisma.missaoDaAula.findFirst({ where: abertaPara(userId, encontroId), select: { id: true, missaoId: true, missao: { select: { conteudo: true } }, ...MEU(userId) } });
  if (!m) return null;
  const total = passosDe(m.missao.conteudo);
  const f = (await andamentos(m.missaoId, total, [userId])).get(userId);
  const c = m.convites[0];
  const refaz = !!f?.terminou && c?.resposta === "comecou" && c.respondidoEm! > f.ultimo;
  return {
    id: m.id,
    titulo: (m.missao.conteudo as unknown as Missao).titulo,
    total,
    passo: refaz ? 1 : (f?.passo ?? 1),
    terminou: !!f?.terminou && !refaz,
    chegou: !!c,
    resposta: (c?.resposta ?? null) as MissaoDoAluno["resposta"],
    ajuda: ajudaDe(m.pedidos[0]),
  };
}

/**
 * A resposta ao convite e a ajuda. Falso serve para tudo que não vale mais ou nunca valeu: missão fechada, aula
 * encerrada ou vencida, outra turma, conta suspensa ou convite inventado. Quem pergunta não descobre qual foi.
 */
export async function doAluno(userId: string, pedido: DoCodeyParaAula, encontroId?: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    // Fechar a missão espera esta resposta entrar, e vice-versa: ninguém começa depois do fim.
    await tx.$queryRaw`SELECT id FROM missoes_da_aula WHERE id = ${pedido.convite} FOR SHARE`;
    const m = await tx.missaoDaAula.findFirst({ where: { id: pedido.convite, ...abertaPara(userId, encontroId) }, select: { id: true, missaoId: true, missao: { select: { conteudo: true } } } });
    if (!m) return false;
    if (pedido.tipo === "resposta-ao-convite") {
      // Quem recusou pode mudar de ideia. Quem começou em um computador não volta atrás pelo outro.
      await tx.$executeRaw`
        INSERT INTO convites_missao ("missaoDaAulaId", "userId", resposta, "respondidoEm") VALUES (${m.id}, ${userId}, ${pedido.resposta}, now() AT TIME ZONE 'UTC')
        ON CONFLICT ("missaoDaAulaId", "userId") DO UPDATE SET resposta = EXCLUDED.resposta, "respondidoEm" = EXCLUDED."respondidoEm"
        WHERE convites_missao.resposta IS NULL OR (convites_missao.resposta = 'recusou' AND EXCLUDED.resposta = 'comecou')`;
      return true;
    }
    const meu = { missaoDaAulaId: m.id, userId, ...ABERTO };
    if (pedido.tipo === "cancelar-ajuda") {
      await tx.pedidoAjuda.updateMany({ where: meu, data: { canceladoEm: new Date() } });
      return true;
    }
    if (pedido.passo > passosDe(m.missao.conteudo)) return false;
    // Já tem um pedido aberto: ele anda para o passo de agora, sem criar outro.
    if (!(await tx.pedidoAjuda.updateMany({ where: meu, data: { passo: pedido.passo } })).count)
      await tx.pedidoAjuda.createMany({ data: { missaoDaAulaId: m.id, userId, missaoId: m.missaoId, passo: pedido.passo }, skipDuplicates: true });
    return true;
  });
}
