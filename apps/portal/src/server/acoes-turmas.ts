"use server";

// Tudo que é exportado aqui é uma rota pública: cada função começa pela guarda.

import { revalidatePath } from "next/cache";
import { temPermissao } from "@funcode/auth/permissao";
import { prisma, type ModalidadeTurma, type Prisma, type SituacaoTurma } from "@funcode/db";
import { deInputDate, gerarDatasSemanais, normalizarHora } from "@/lib/datas";
import { registrarAcao } from "./auditoria";
import { exigirAdmin, exigirInstrutor } from "./guardas";
import { notificar } from "./notificacoes";
import type { ResultadoTurma } from "./tipos";
import { alterarTurma, chamarProximo, colocarNaTurma, type Recusa } from "./vagas";
import { plural } from "@/lib/texto";

const MODALIDADES: ModalidadeTurma[] = ["ONLINE", "PRESENCIAL", "HIBRIDA"];
const SITUACOES: SituacaoTurma[] = ["RASCUNHO", "INSCRICOES_ABERTAS", "EM_ANDAMENTO", "CONCLUIDA", "CANCELADA"];

const falha = (mensagem: string): ResultadoTurma => ({ ok: false, mensagem });
const RECUSA: Partial<Record<Recusa, string>> = {
  "nao-existe": "Turma não encontrada.",
  encerrada: "Esta turma não recebe mais alunos.",
  lotada: "A turma está lotada. Vaga guardada para quem está pagando também conta.",
  "ja-na-turma": "Esta pessoa já está na turma.",
  "fila-vazia": "Não há ninguém nesta fila para chamar.",
};
const campo = (d: FormData, nome: string) => String(d.get(nome) ?? "").trim().slice(0, 2000) || null;

/** Link de sala só com https: ele vira um `href` na tela do aluno. */
function linkSeguro(d: FormData): string | null | false {
  const link = campo(d, "linkOnline");
  if (!link) return null;
  return /^https:\/\/\S+$/i.test(link) ? link : false;
}

function atualizarTelas(cohortId: string) {
  revalidatePath("/admin/turmas");
  revalidatePath("/admin/turmas/espera");
  revalidatePath(`/admin/turmas/${cohortId}`, "layout");
  revalidatePath(`/professor/turmas/${cohortId}`, "layout");
}

export async function salvarTurma(_: ResultadoTurma | null, dados: FormData): Promise<ResultadoTurma> {
  const ator = await exigirAdmin();
  const id = campo(dados, "id");
  const nome = campo(dados, "nome") ?? "";
  const courseId = campo(dados, "courseId") ?? "";
  const modalidade = MODALIDADES.find((m) => m === dados.get("modalidade")) ?? "ONLINE";
  const situacao = SITUACOES.find((s) => s === dados.get("situacao")) ?? "RASCUNHO";
  if (nome.length < 3) return falha("O nome da turma precisa de ao menos 3 caracteres.");
  if (!(await prisma.course.findUnique({ where: { id: courseId } }))) return falha("Escolha o curso da turma.");

  const local = campo(dados, "local");
  const linkOnline = linkSeguro(dados);
  if (linkOnline === false) return falha("O link precisa começar com https://.");
  if (modalidade !== "ONLINE" && !local) return falha("Turma presencial ou híbrida precisa do local dos encontros.");
  if (modalidade === "ONLINE" && !linkOnline) return falha("Turma online precisa do link da sala virtual.");

  const vagasTexto = campo(dados, "vagas");
  const vagas = vagasTexto ? Number(vagasTexto) : null;
  if (vagas !== null && (!Number.isInteger(vagas) || vagas < 1 || vagas > 10_000)) return falha("Vagas deve ser um número inteiro de 1 a 10.000.");
  const inicioEm = deInputDate(campo(dados, "inicioEm") ?? "");
  const fimEm = deInputDate(campo(dados, "fimEm") ?? "");
  if (inicioEm && fimEm && fimEm < inicioEm) return falha("A data de término é anterior à de início.");

  const instrutorId = campo(dados, "instrutorId");
  if (instrutorId) {
    const instrutor = await prisma.user.findUnique({ where: { id: instrutorId }, select: { papel: true } });
    if (!temPermissao(instrutor?.papel, "INSTRUTOR")) return falha("Escolha um instrutor válido.");
  }

  const comuns = {
    nome,
    courseId,
    modalidade,
    situacao,
    local,
    linkOnline,
    vagas,
    instrutorId,
    inicioEm,
    fimEm,
    descricao: campo(dados, "descricao"),
    endereco: campo(dados, "endereco"),
    cidade: campo(dados, "cidade"),
    uf: campo(dados, "uf")?.toUpperCase().slice(0, 2) ?? null,
    sala: campo(dados, "sala"),
    observacoes: campo(dados, "observacoes"),
  };
  let turmaId = id;
  if (id) {
    // Com a turma travada: ninguém entra entre a contagem e a gravação do novo limite.
    const r = await alterarTurma(prisma, id, comuns);
    if (!r.ok) return falha(r.inscritos ? `A turma já tem ${plural(r.inscritos, "inscrito", "inscritos")}. Não dá para limitar a ${vagas}.` : "Turma não encontrada.");
  } else {
    turmaId = (await prisma.cohort.create({ data: comuns })).id;
  }
  await registrarAcao(ator, { acao: id ? "turma.alterada" : "turma.criada", entidade: "Cohort", entidadeId: turmaId, resumo: nome });
  atualizarTelas(turmaId!);
  return { ok: true, mensagem: id ? "Turma atualizada." : "Turma criada.", cohortId: turmaId! };
}

function dadosDoEncontro(dados: FormData, data: Date, linkOnline: string | null) {
  return {
    data,
    linkOnline,
    titulo: campo(dados, "titulo"),
    pauta: campo(dados, "pauta"),
    horaInicio: normalizarHora(String(dados.get("horaInicio") ?? "")) || null,
    horaFim: normalizarHora(String(dados.get("horaFim") ?? "")) || null,
    modalidade: dados.get("modalidade") === "REMOTO" ? ("REMOTO" as const) : ("PRESENCIAL" as const),
    local: campo(dados, "local"),
    endereco: campo(dados, "endereco"),
    sala: campo(dados, "sala"),
  };
}

async function proximaOrdem(tx: Prisma.TransactionClient, cohortId: string) {
  const ultimo = await tx.cohortMeeting.findFirst({ where: { cohortId }, orderBy: { ordem: "desc" } });
  return (ultimo?.ordem ?? 0) + 1;
}

export async function adicionarEncontro(_: ResultadoTurma | null, dados: FormData): Promise<ResultadoTurma> {
  await exigirAdmin();
  const cohortId = String(dados.get("cohortId") ?? "");
  const data = deInputDate(String(dados.get("data") ?? ""));
  const link = linkSeguro(dados);
  if (!data) return falha("Informe a data do encontro.");
  if (link === false) return falha("O link precisa começar com https://.");
  await prisma.cohortMeeting.create({
    data: { ...dadosDoEncontro(dados, data, link), cohortId, ordem: await proximaOrdem(prisma, cohortId) },
  });
  atualizarTelas(cohortId);
  return { ok: true, mensagem: "Encontro adicionado." };
}

/** Encontros semanais de uma vez; cada um pode ser ajustado depois. */
export async function gerarEncontrosEmSerie(_: ResultadoTurma | null, dados: FormData): Promise<ResultadoTurma> {
  await exigirAdmin();
  const cohortId = String(dados.get("cohortId") ?? "");
  const primeira = deInputDate(String(dados.get("primeiraData") ?? ""));
  const quantidade = Number(dados.get("quantidade") ?? 0);
  const intervalo = Number(dados.get("intervaloSemanas") ?? 1) || 1;
  if (!primeira) return falha("Informe a data do primeiro encontro.");
  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > 60) return falha("A quantidade vai de 1 a 60.");
  const turma = await prisma.cohort.findUnique({ where: { id: cohortId } });
  if (!turma) return falha("Turma não encontrada.");

  const datas = gerarDatasSemanais(primeira, quantidade, intervalo);
  const online = turma.modalidade === "ONLINE";
  const base = await proximaOrdem(prisma, cohortId);
  await prisma.$transaction([
    prisma.cohortMeeting.createMany({
      data: datas.map((data, i) => ({
        cohortId,
        ordem: base + i,
        data,
        horaInicio: normalizarHora(String(dados.get("horaInicio") ?? "")) || null,
        horaFim: normalizarHora(String(dados.get("horaFim") ?? "")) || null,
        modalidade: online ? ("REMOTO" as const) : ("PRESENCIAL" as const),
        local: online ? null : turma.local,
        endereco: online ? null : turma.endereco,
        sala: online ? null : turma.sala,
        linkOnline: online ? turma.linkOnline : null,
      })),
    }),
    prisma.cohort.update({
      where: { id: cohortId },
      data: { inicioEm: turma.inicioEm ?? datas[0], fimEm: datas.at(-1) },
    }),
  ]);
  atualizarTelas(cohortId);
  return { ok: true, mensagem: plural(datas.length, "encontro criado.", "encontros criados.") };
}

export async function editarEncontro(_: ResultadoTurma | null, dados: FormData): Promise<ResultadoTurma> {
  await exigirAdmin();
  const id = String(dados.get("id") ?? "");
  const cohortId = String(dados.get("cohortId") ?? "");
  const data = deInputDate(String(dados.get("data") ?? ""));
  const link = linkSeguro(dados);
  if (!data) return falha("Data inválida.");
  if (link === false) return falha("O link precisa começar com https://.");
  await prisma.cohortMeeting.updateMany({ where: { id, cohortId }, data: dadosDoEncontro(dados, data, link) });
  atualizarTelas(cohortId);
  return { ok: true, mensagem: "Encontro atualizado." };
}

async function mudarEncontro(dados: FormData, mudanca: { canceladoEm: Date | null; motivoCancelamento: string | null }) {
  const cohortId = String(dados.get("cohortId") ?? "");
  await prisma.cohortMeeting.updateMany({ where: { id: String(dados.get("id") ?? ""), cohortId }, data: mudanca });
  atualizarTelas(cohortId);
}

export async function cancelarEncontro(dados: FormData): Promise<void> {
  await exigirAdmin();
  await mudarEncontro(dados, { canceladoEm: new Date(), motivoCancelamento: campo(dados, "motivo") });
}

export async function reativarEncontro(dados: FormData): Promise<void> {
  await exigirAdmin();
  await mudarEncontro(dados, { canceladoEm: null, motivoCancelamento: null });
}

export async function removerEncontro(dados: FormData): Promise<void> {
  await exigirAdmin();
  const cohortId = String(dados.get("cohortId") ?? "");
  // Encontro com chamada só se cancela: excluir apagaria a presença.
  await prisma.cohortMeeting.deleteMany({ where: { id: String(dados.get("id") ?? ""), cohortId, presencas: { none: {} } } });
  atualizarTelas(cohortId);
}

/** Chamada: o admin em qualquer turma; o instrutor só na dele, e só de quem é da turma. */
export async function registrarPresenca(_: ResultadoTurma | null, dados: FormData): Promise<ResultadoTurma> {
  const ator = await exigirInstrutor();
  const meetingId = String(dados.get("meetingId") ?? "");
  const encontro = await prisma.cohortMeeting.findUnique({
    where: { id: meetingId },
    include: { cohort: { include: { membros: { select: { userId: true } } } } },
  });
  if (!encontro || (ator.papel !== "ADMIN" && encontro.cohort.instrutorId !== ator.id)) return falha("Encontro não encontrado.");

  const membros = new Set(encontro.cohort.membros.map((m) => m.userId));
  const marcacoes: { userId: string; situacao: "PRESENTE" | "FALTA" | "JUSTIFICADA" }[] = [];
  const semMarcacao: string[] = [];
  for (const [chave, valor] of dados.entries()) {
    const userId = chave.startsWith("presenca_") ? chave.slice("presenca_".length) : "";
    if (!membros.has(userId)) continue;
    if (valor === "PRESENTE" || valor === "FALTA" || valor === "JUSTIFICADA") marcacoes.push({ userId, situacao: valor });
    else semMarcacao.push(userId);
  }
  await prisma.$transaction([
    prisma.meetingAttendance.deleteMany({ where: { meetingId, userId: { in: semMarcacao } } }),
    ...marcacoes.map((m) =>
      prisma.meetingAttendance.upsert({
        where: { meetingId_userId: { meetingId, userId: m.userId } },
        create: { meetingId, ...m },
        update: { situacao: m.situacao, registradoEm: new Date() },
      }),
    ),
  ]);
  atualizarTelas(encontro.cohortId);
  return { ok: true, mensagem: `Chamada registrada: ${plural(marcacoes.length, "aluno", "alunos")}.` };
}

export async function adicionarMembro(_: ResultadoTurma | null, dados: FormData): Promise<ResultadoTurma> {
  const ator = await exigirAdmin();
  const cohortId = String(dados.get("cohortId") ?? "");
  const email = String(dados.get("email") ?? "").toLowerCase().trim();
  const pessoa = await prisma.user.findUnique({ where: { email }, select: { id: true, nome: true } });
  if (!pessoa) return falha("Não há conta com esse e-mail.");
  const r = await colocarNaTurma(prisma, cohortId, pessoa.id);
  if (!r.ok) return falha(RECUSA[r.motivo]!);
  await registrarAcao(ator, { acao: "turma.aluno.adicionado", entidade: "Cohort", entidadeId: cohortId, resumo: `${pessoa.nome} em ${r.turma.nome}` });
  atualizarTelas(cohortId);
  return { ok: true, mensagem: `${pessoa.nome} entrou na turma.` };
}

/** Quem está primeiro na fila (da turma ou da cidade dela) entra, se houver vaga. */
export async function chamarDaFila(_: ResultadoTurma | null, dados: FormData): Promise<ResultadoTurma> {
  const ator = await exigirAdmin();
  const cohortId = String(dados.get("cohortId") ?? "");
  const r = await chamarProximo(prisma, cohortId, String(dados.get("fila") ?? ""));
  if (!r.ok) return falha(RECUSA[r.motivo]!);
  const pessoa = await prisma.user.findUniqueOrThrow({ where: { id: r.userId }, select: { nome: true } });
  await registrarAcao(ator, { acao: "turma.fila.chamado", entidade: "Cohort", entidadeId: cohortId, resumo: `${pessoa.nome} entrou em ${r.turma.nome}` });
  await notificar({
    userId: r.userId,
    assunto: "fila.chamada",
    titulo: "Abriu uma vaga: você está na turma",
    corpo: `Você saiu da lista de espera e entrou na turma ${r.turma.nome}. As datas e o local estão na tela Turma.`,
    link: "/app/turma",
    porEmail: true,
    autorNome: "Equipe Fun Code",
  });
  atualizarTelas(cohortId);
  return { ok: true, mensagem: `${pessoa.nome} entrou na turma e recebeu o aviso.` };
}

export async function tirarDaFila(dados: FormData): Promise<void> {
  const ator = await exigirAdmin();
  const where = { id: String(dados.get("id") ?? ""), listaDeEspera: true, pagaEm: null };
  const item = await prisma.inscricao.findFirst({ where, include: { turma: { select: { nome: true } } } });
  if (!item) return;
  await prisma.inscricao.deleteMany({ where });
  await registrarAcao(ator, { acao: "turma.fila.removido", entidade: "Cohort", entidadeId: item.cohortId, resumo: `${item.nome} saiu da fila de ${item.turma?.nome ?? item.cidade}` });
  revalidatePath("/admin/turmas", "layout");
}

export async function removerMembro(dados: FormData): Promise<void> {
  const ator = await exigirAdmin();
  const cohortId = String(dados.get("cohortId") ?? "");
  const userId = String(dados.get("userId") ?? "");
  const membro = await prisma.cohortMember.findUnique({ where: { cohortId_userId: { cohortId, userId } }, include: { user: { select: { nome: true } }, cohort: { select: { nome: true } } } });
  if (!membro) return;
  await prisma.cohortMember.deleteMany({ where: { cohortId, userId } });
  await registrarAcao(ator, { acao: "turma.aluno.removido", entidade: "Cohort", entidadeId: cohortId, resumo: `${membro.user.nome} saiu de ${membro.cohort.nome}` });
  atualizarTelas(cohortId);
}
