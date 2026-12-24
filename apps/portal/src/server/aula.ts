// A aula ao vivo. Quem chama já conferiu quem a pessoa é; aqui se confere a que aula ela chega.
// Anotações, respostas e a opção certa só saem para o professor (e, a certa, depois de a votação fechar).
import { cache } from "react";
import { Prisma, prisma } from "@funcode/db";
import { semSegredo, type Slide } from "@funcode/db/roteiro";
import { aoVivo, VENCE_MS } from "@/lib/aula";
import type { EstadoDoAluno, EstadoDoProfessor, EstadoDoTelao, VotacaoNaTela } from "@/components/aula/tipos";
import { abrirMissao, fecharMissoes, missaoDoAluno, painelDaMissao, viva } from "./missao-da-aula";

const ENCONTRO = {
  id: true,
  ordem: true,
  titulo: true,
  data: true,
  horaInicio: true,
  canceladoEm: true,
  cohort: { select: { id: true, nome: true, courseId: true, instrutorId: true } },
} satisfies Prisma.CohortMeetingSelect;

export type Encontro = Prisma.CohortMeetingGetPayload<{ select: typeof ENCONTRO }>;

/** O encontro, só para o admin ou o professor da turma dele. Nulo serve para "não existe" e "não é seu". */
export const encontroDaEquipe = cache(async (eu: { id: string; papel: string }, id: string): Promise<Encontro | null> => {
  const e = await prisma.cohortMeeting.findUnique({ where: { id }, select: ENCONTRO });
  return e && (eu.papel === "ADMIN" || e.cohort.instrutorId === eu.id) ? e : null;
});

/** O encontro, só para quem é da turma e está com a conta ativa. */
export const encontroDoAluno = cache(async (userId: string, id: string): Promise<Encontro | null> =>
  prisma.cohortMeeting.findFirst({ where: { id, cohort: { membros: { some: { userId, user: { situacao: "ATIVO" } } } } }, select: ENCONTRO }),
);

/** A sessão do encontro que vale: a mais nova. */
export const sessaoDe = (encontroId: string) =>
  prisma.liveSession.findFirst({ where: { meetingId: encontroId }, orderBy: [{ iniciadaEm: "desc" }, { id: "desc" }], include: { script: { select: { id: true, ordem: true, titulo: true } } } });
export type Sessao = NonNullable<Awaited<ReturnType<typeof sessaoDe>>>;

// Um roteiro gravado não muda (ver gravarConteudo), então vale guardar o que já foi lido.
const roteiros = new Map<string, Slide[]>();
export async function slidesDe(scriptId: string): Promise<Slide[]> {
  const guardado = roteiros.get(scriptId);
  if (guardado) return guardado;
  const passos = await prisma.scriptStep.findMany({ where: { scriptId }, orderBy: { ordem: "asc" }, select: { blocos: true } });
  const slides = passos.map((p) => p.blocos as unknown as Slide);
  if (slides.length) {
    if (roteiros.size > 100) roteiros.clear();
    roteiros.set(scriptId, slides);
  }
  return slides;
}

/** As semanas que o professor pode dar nesta turma. */
export const roteirosDoCurso = (courseId: string) =>
  prisma.lessonScript.findMany({ where: { courseId, ativo: true, meetingId: null }, orderBy: { ordem: "asc" }, select: { id: true, ordem: true, titulo: true } });

/**
 * Começa ou retoma. A linha do encontro é travada: dois cliques, ou duas abas, chegam à mesma sessão.
 * Aula encerrada da mesma semana é reaberta, com os votos que já tinha.
 */
export async function comecar(encontro: Encontro, semana: number): Promise<"ok" | "sem-slides" | "cancelado"> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM cohort_meetings WHERE id = ${encontro.id} FOR UPDATE`;
    const atual = await tx.liveSession.findFirst({ where: { meetingId: encontro.id }, orderBy: [{ iniciadaEm: "desc" }, { id: "desc" }], include: { script: { select: { ordem: true } } } });
    if (atual && aoVivo(atual)) return "ok";
    if (encontro.canceladoEm) return "cancelado";
    // Uma sessão esquecida aberta não conta mais: fica encerrada antes de qualquer outra.
    await tx.liveSession.updateMany({ where: { meetingId: encontro.id, encerradaEm: null }, data: { encerradaEm: new Date() } });
    await fecharMissoes(tx, { meetingId: encontro.id });
    if (atual && atual.script.ordem === semana) {
      await tx.liveSession.update({ where: { id: atual.id }, data: { encerradaEm: null, iniciadaEm: new Date() } });
      return "ok";
    }
    const roteiro = await tx.lessonScript.findFirst({ where: { courseId: encontro.cohort.courseId, ordem: semana, ativo: true, meetingId: null }, select: { id: true } });
    if (!roteiro) return "sem-slides";
    await tx.liveSession.create({ data: { scriptId: roteiro.id, meetingId: encontro.id } });
    return "ok";
  });
}

/** Só anda se a aula ainda está em `de`: o mesmo pedido repetido, ou de outra aba, não pula slide. */
export async function irPara(encontroId: string, sessao: string, de: number, para: number) {
  const s = await prisma.liveSession.findFirst({ where: viva(encontroId, sessao), select: { scriptId: true } });
  if (!s || !Number.isInteger(para) || !Number.isInteger(de) || para < 1 || para > (await slidesDe(s.scriptId)).length) return;
  await prisma.$executeRaw`UPDATE live_sessions SET "passoAtual" = ${para}, "maiorPasso" = GREATEST("maiorPasso", ${para})
    WHERE id = ${sessao} AND "encerradaEm" IS NULL AND "passoAtual" = ${de}`;
}

export async function abrirVotacao(encontroId: string, sessao: string, passo: number) {
  const s = await prisma.liveSession.findFirst({ where: viva(encontroId, sessao), select: { scriptId: true, passoAtual: true } });
  if (!s || s.passoAtual !== passo) return;
  const v = (await slidesDe(s.scriptId))[passo - 1]?.votacao;
  if (!v) return;
  await prisma.votacao.createMany({ data: { liveSessionId: sessao, passo, pergunta: v.pergunta, opcoes: v.opcoes }, skipDuplicates: true });
}

/** A missão do slide vai para os Codeys da turma, como convite. */
export async function abrirMissaoDoSlide(encontroId: string, sessao: string, passo: number): Promise<"ok" | "sem-missao"> {
  if (!Number.isInteger(passo)) return "ok";
  const s = await prisma.liveSession.findFirst({ where: viva(encontroId, sessao), select: { scriptId: true } });
  return s ? abrirMissao(encontroId, sessao, passo, (await slidesDe(s.scriptId))[passo - 1]?.missao) : "ok";
}

export async function encerrarVotacao(encontroId: string, sessao: string, passo: number) {
  if (!Number.isInteger(passo)) return;
  await prisma.votacao.updateMany({ where: { passo, encerradaEm: null, sessao: viva(encontroId, sessao) }, data: { encerradaEm: new Date() } });
}

export async function encerrarAula(encontroId: string, sessao: string) {
  const agora = new Date();
  await prisma.$transaction(async (tx) => {
    // Primeiro a aula: abrir uma missão trava a mesma linha e não entra depois do fim.
    await tx.liveSession.updateMany({ where: { id: sessao, meetingId: encontroId, encerradaEm: null }, data: { encerradaEm: agora } });
    await tx.votacao.updateMany({ where: { encerradaEm: null, sessao: { id: sessao, meetingId: encontroId } }, data: { encerradaEm: agora } });
    await fecharMissoes(tx, { id: sessao, meetingId: encontroId });
  });
  presentes.delete(sessao);
}

/** Uma vez por pessoa, só com a votação aberta e uma opção que existe. O banco garante o "uma vez". */
export async function votar(userId: string, encontroId: string, sessao: string, passo: number, opcao: number): Promise<"ok" | "ja-votou" | "fechada" | "invalida"> {
  if (!Number.isInteger(passo) || !Number.isInteger(opcao)) return "invalida";
  try {
    return await prisma.$transaction(async (tx) => {
      // A trava segura o "encerrar" do professor até este voto entrar, e vice-versa.
      const [votacao] = await tx.$queryRaw<{ id: string; opcoes: string[] }[]>`
        SELECT v.id, v.opcoes FROM votacoes v JOIN live_sessions s ON s.id = v."liveSessionId"
        WHERE s.id = ${sessao} AND s."meetingId" = ${encontroId} AND s."encerradaEm" IS NULL
          AND s."iniciadaEm" > ${new Date(Date.now() - VENCE_MS)} AND v.passo = ${passo} AND v."encerradaEm" IS NULL
        FOR SHARE OF v`;
      if (!votacao) return "fechada";
      if (opcao < 0 || opcao >= votacao.opcoes.length) return "invalida";
      await tx.voto.create({ data: { votacaoId: votacao.id, userId, opcao } });
      return "ok";
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return "ja-votou";
    throw e;
  }
}

async function totaisDe(votacaoId: string, opcoes: number) {
  const contagem = await prisma.voto.groupBy({ by: ["opcao"], where: { votacaoId }, _count: { _all: true } });
  return Array.from({ length: opcoes }, (_, i) => contagem.find((c) => c.opcao === i)?._count._all ?? 0);
}

/** A votação de um slide, no que o telão e o celular podem saber: os números e a certa só depois de fechar. */
async function votacaoNaTela(sessaoId: string, passo: number, slide: Slide, userId?: string): Promise<VotacaoNaTela | null> {
  if (!slide.votacao) return null;
  const v = await prisma.votacao.findUnique({
    where: { liveSessionId_passo: { liveSessionId: sessaoId, passo } },
    include: { _count: { select: { votos: true } }, votos: { where: { userId: userId ?? "" }, select: { opcao: true } } },
  });
  if (!v) return { situacao: "esperando", votos: 0, meuVoto: null };
  const meuVoto = v.votos[0]?.opcao ?? null;
  // No celular a contagem não vai enquanto está aberta: mudaria a resposta a cada voto de um colega.
  if (!v.encerradaEm) return { situacao: "aberta", votos: userId ? 0 : v._count.votos, meuVoto };
  return { situacao: "encerrada", votos: v._count.votos, meuVoto, totais: await totaisDe(v.id, slide.votacao.opcoes.length), correta: slide.votacao.correta, explicacao: slide.votacao.explicacao };
}

// Celulares vistos há pouco, só em memória (um contêiner). Serve ao número na tela do professor; nada é gravado.
const presentes = new Map<string, Map<string, number>>();
const marcar = (sessao: string, userId: string) => {
  if (!presentes.has(sessao)) {
    if (presentes.size > 200) presentes.clear();
    presentes.set(sessao, new Map());
  }
  presentes.get(sessao)!.set(userId, Date.now());
};
const acompanhando = (sessao: string) => [...(presentes.get(sessao)?.values() ?? [])].filter((t) => t > Date.now() - 25_000).length;

export async function estadoDoAluno(userId: string, encontroId: string, ver?: number): Promise<EstadoDoAluno> {
  const s = await sessaoDe(encontroId);
  if (!s) return { situacao: "aguardando" };
  if (!aoVivo(s)) return { situacao: "encerrada" };
  marcar(s.id, userId);
  const slides = await slidesDe(s.scriptId);
  // Dá para rever até onde a aula chegou; o que vem depois não sai.
  const n = ver && Number.isInteger(ver) && ver >= 1 && ver <= s.maiorPasso ? ver : s.passoAtual;
  const slide = slides[n - 1];
  if (!slide) return { situacao: "aguardando" };
  return { situacao: "ao-vivo", sessao: s.id, passo: s.passoAtual, maior: s.maiorPasso, total: slides.length, n, slide: semSegredo(slide), votacao: await votacaoNaTela(s.id, n, slide, userId), missao: await missaoDoAluno(userId, encontroId) };
}

export async function estadoDoTelao(encontroId: string): Promise<EstadoDoTelao> {
  const s = await sessaoDe(encontroId);
  if (!s) return { situacao: "aguardando" };
  if (!aoVivo(s)) return { situacao: "encerrada", sessao: s.id };
  const slide = (await slidesDe(s.scriptId))[s.passoAtual - 1];
  if (!slide) return { situacao: "aguardando" };
  return { situacao: "ao-vivo", sessao: s.id, passo: s.passoAtual, votacao: await votacaoNaTela(s.id, s.passoAtual, slide) };
}

export async function estadoDoProfessor(encontroId: string): Promise<EstadoDoProfessor> {
  const s = await sessaoDe(encontroId);
  if (!s) return { situacao: "aguardando" };
  if (!aoVivo(s)) return { situacao: "encerrada", sessao: s.id };
  const votacoes = await prisma.votacao.findMany({ where: { liveSessionId: s.id }, orderBy: { passo: "asc" }, include: { votos: { select: { opcao: true } } } });
  return {
    situacao: "ao-vivo",
    sessao: s.id,
    passo: s.passoAtual,
    acompanhando: acompanhando(s.id),
    // Só os totais: quem votou em quê não vai para a tela.
    votacoes: votacoes.map((v) => ({ passo: v.passo, aberta: !v.encerradaEm, totais: (v.opcoes as string[]).map((_, i) => v.votos.filter((x) => x.opcao === i).length) })),
    missao: await painelDaMissao(s.id),
  };
}

/** O que fica para a turma depois da aula: os slides vistos, as votações e o que fazer em casa. */
export async function resumoDa(sessao: Sessao, userId: string) {
  const slides = await slidesDe(sessao.scriptId);
  const votacoes = await prisma.votacao.findMany({ where: { liveSessionId: sessao.id }, include: { votos: { select: { opcao: true, userId: true } } } });
  const vistos = slides.slice(0, sessao.maiorPasso).map((s, i) => {
    const v = votacoes.find((x) => x.passo === i + 1);
    return {
      slide: semSegredo(s),
      resposta: s.resposta,
      votacao:
        s.votacao && v
          ? {
              correta: s.votacao.correta,
              explicacao: s.votacao.explicacao,
              totais: s.votacao.opcoes.map((_, o) => v.votos.filter((x) => x.opcao === o).length),
              meuVoto: v.votos.find((x) => x.userId === userId)?.opcao ?? null,
            }
          : null,
    };
  });
  return { titulo: sessao.script.titulo, vistos, casa: slides.filter((s) => s.casa).map(semSegredo) };
}

/** As aulas das turmas da pessoa: a que está acontecendo e as que têm resumo. */
export async function aulasDoAluno(userId: string) {
  const sessoes = await prisma.liveSession.findMany({
    where: { meeting: { cohort: { membros: { some: { userId, user: { situacao: "ATIVO" } } } } } },
    orderBy: [{ iniciadaEm: "desc" }, { id: "desc" }],
    select: { iniciadaEm: true, encerradaEm: true, meetingId: true, script: { select: { titulo: true } }, meeting: { select: { ordem: true, titulo: true, data: true, cohort: { select: { nome: true } } } } },
  });
  const porEncontro = new Map<string, (typeof sessoes)[number]>();
  for (const s of sessoes) if (s.meetingId && !porEncontro.has(s.meetingId)) porEncontro.set(s.meetingId, s);
  return [...porEncontro.values()].map((s) => ({ encontroId: s.meetingId!, aoVivo: aoVivo(s), aula: s.script.titulo, ordem: s.meeting!.ordem, titulo: s.meeting!.titulo, data: s.meeting!.data, turma: s.meeting!.cohort.nome }));
}
