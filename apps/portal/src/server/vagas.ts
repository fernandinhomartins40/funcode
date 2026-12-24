import type { Prisma, PrismaClient } from "@funcode/db";

// Vagas e lista de espera. É o ÚNICO lugar que põe alguém numa turma ou diminui as vagas.
// Tudo aqui trava a linha da turma (`FOR UPDATE`) antes de contar: quem chega junto espera a vez
// e conta de novo, já vendo o que o outro gravou. Não é "use server": quem chama já passou pela guarda.

type Tx = Prisma.TransactionClient;
/** O banco, ou uma transação já aberta: o pagamento confirma e matricula em uma só. */
type Banco = PrismaClient | Tx;

export type Recusa = "nao-existe" | "encerrada" | "lotada" | "ja-na-turma" | "fila-vazia" | "com-vaga" | "ja-na-fila" | "tem-fila";

/** Chave da fila de uma cidade, sem depender de acento, maiúscula ou espaço a mais. */
export function filaDaCidade(cidade: string, uf: string) {
  const nome = cidade.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return `cidade:${uf.trim().toUpperCase()}:${nome}`;
}

/** Abre a transação já com a turma travada. */
function comTurmaTravada<T>(banco: Banco, cohortId: string, fazer: (tx: Tx, turma: Awaited<ReturnType<typeof ler>>) => Promise<T>) {
  const travar = async (tx: Tx) => {
    await tx.$queryRaw`SELECT id FROM cohorts WHERE id = ${cohortId} FOR UPDATE`;
    return fazer(tx, await ler(tx, cohortId));
  };
  return "$transaction" in banco && typeof banco.$transaction === "function" ? banco.$transaction(travar, { maxWait: 15_000, timeout: 15_000 }) : travar(banco as Tx);
}

/** Vaga guardada para quem está pagando. Vale até a hora marcada, e só enquanto a pessoa não entrou. */
export const reservaValida = (agora = new Date()) => ({ listaDeEspera: false, reservaAte: { gt: agora } }) satisfies Prisma.InscricaoWhereInput;
const ler = (tx: Tx, id: string) =>
  tx.cohort.findUnique({ where: { id }, include: { _count: { select: { membros: true, inscricoes: { where: reservaValida() } } } } });

type Turma = NonNullable<Awaited<ReturnType<typeof ler>>>;
const lotada = (t: Turma, reservas = t._count.inscricoes) => t.vagas !== null && t._count.membros + reservas >= t.vagas;
/** Quem está na fila da turma e pode ser chamado. */
const esperando = (tx: Tx, cohortId: string) => tx.inscricao.count({ where: { fila: cohortId, listaDeEspera: true, user: { situacao: "ATIVO" } } });
const encerrada = (t: Turma) => t.situacao === "CANCELADA" || t.situacao === "CONCLUIDA";
const filasDaTurma = (t: Turma) => [t.id, ...(t.cidade && t.uf ? [filaDaCidade(t.cidade, t.uf)] : [])];

/** Grava a matrícula e tira a pessoa das filas que ela resolve. Só com a turma travada e com vaga. */
async function matricular(tx: Tx, turma: Turma, userId: string) {
  await tx.cohortMember.create({ data: { cohortId: turma.id, userId } });
  await tx.inscricao.updateMany({ where: { userId, fila: { in: filasDaTurma(turma) } }, data: { listaDeEspera: false, fila: null, cohortId: turma.id } });
  // Entrou: a reserva dela não pode contar junto com o lugar.
  await tx.inscricao.updateMany({ where: { userId, cohortId: turma.id, reservaAte: { not: null } }, data: { reservaAte: null } });
}

export function colocarNaTurma(banco: Banco, cohortId: string, userId: string) {
  return comTurmaTravada(banco, cohortId, async (tx, turma) => {
    if (!turma) return { ok: false as const, motivo: "nao-existe" as Recusa };
    if (encerrada(turma)) return { ok: false as const, motivo: "encerrada" as Recusa };
    if (await tx.cohortMember.findUnique({ where: { cohortId_userId: { cohortId, userId } } })) return { ok: false as const, motivo: "ja-na-turma" as Recusa };
    // A reserva da própria pessoa não a impede de entrar.
    const deOutros = await tx.inscricao.count({ where: { ...reservaValida(), cohortId, OR: [{ userId: null }, { userId: { not: userId } }] } });
    if (lotada(turma, deOutros)) return { ok: false as const, motivo: "lotada" as Recusa };
    await matricular(tx, turma, userId);
    return { ok: true as const, turma };
  });
}

/**
 * Guarda uma vaga por alguns minutos para quem vai pagar. Quem já está na turma não precisa de reserva.
 * Com gente na fila, a vaga que abre é de quem espera: comprar não fura a fila.
 */
export function reservarVaga(tx: Tx, cohortId: string, userId: string, inscricao: Prisma.InscricaoUncheckedCreateInput, ate: Date) {
  return comTurmaTravada(tx, cohortId, async (_, turma) => {
    if (!turma) return { ok: false as const, motivo: "nao-existe" as Recusa };
    const dados = { ...inscricao, modalidade: turma.modalidade, cidade: turma.cidade, cohortId };
    if (encerrada(turma)) return { ok: false as const, motivo: "encerrada" as Recusa };
    if (await tx.cohortMember.findUnique({ where: { cohortId_userId: { cohortId, userId } } })) return { ok: true as const, inscricao: await tx.inscricao.create({ data: dados }) };
    if (turma.situacao !== "INSCRICOES_ABERTAS") return { ok: false as const, motivo: "nao-existe" as Recusa };
    if (lotada(turma)) return { ok: false as const, motivo: "lotada" as Recusa };
    if (await esperando(tx, cohortId)) return { ok: false as const, motivo: "tem-fila" as Recusa };
    return { ok: true as const, inscricao: await tx.inscricao.create({ data: { ...dados, reservaAte: ate } }) };
  });
}

/**
 * Quem pagou e não coube: vai para a fila da turma (ou da cidade, se a turma acabou), na frente de quem não pagou.
 * Devolve falso quando não há fila possível; o pedido continua na lista do admin.
 */
export function esperarPago(tx: Tx, inscricaoId: string, userId: string, cohortId: string) {
  return comTurmaTravada(tx, cohortId, async (_, turma) => {
    const fila = !turma ? null : !encerrada(turma) ? turma.id : turma.cidade && turma.uf ? filaDaCidade(turma.cidade, turma.uf) : null;
    if (!fila) {
      await tx.inscricao.update({ where: { id: inscricaoId }, data: { pagaEm: new Date(), reservaAte: null } });
      return false;
    }
    // Um lugar por pessoa em cada fila: o pedido pago toma o lugar do antigo, que fica só como registro.
    await tx.inscricao.updateMany({ where: { userId, fila, id: { not: inscricaoId } }, data: { fila: null, listaDeEspera: false } });
    await tx.inscricao.update({ where: { id: inscricaoId }, data: { listaDeEspera: true, fila, pagaEm: new Date(), reservaAte: null } });
    return true;
  });
}

/** Compra desfeita: devolve a vaga e sai das filas que esta compra abriu. */
export async function devolverVaga(tx: Tx, inscricaoId: string, userId: string) {
  const i = await tx.inscricao.update({ where: { id: inscricaoId }, data: { listaDeEspera: false, fila: null, pagaEm: null, reservaAte: null } });
  if (i.cohortId) await tx.cohortMember.deleteMany({ where: { cohortId: i.cohortId, userId } });
}

/** Põe na turma o primeiro da fila: a da própria turma ou a da cidade dela. */
export function chamarProximo(banco: Banco, cohortId: string, fila: string) {
  return comTurmaTravada(banco, cohortId, async (tx, turma) => {
    if (!turma || !filasDaTurma(turma).includes(fila)) return { ok: false as const, motivo: "nao-existe" as Recusa };
    if (encerrada(turma)) return { ok: false as const, motivo: "encerrada" as Recusa };
    if (lotada(turma)) return { ok: false as const, motivo: "lotada" as Recusa };
    // A fila de uma cidade serve a mais de uma turma: trava a linha e pula a que outra chamada já pegou.
    const [primeiro] = await tx.$queryRaw<{ userId: string }[]>`
      SELECT i."userId" FROM inscricoes i JOIN users u ON u.id = i."userId"
      WHERE i.fila = ${fila} AND i."listaDeEspera" AND u.situacao = 'ATIVO'
        AND NOT EXISTS (SELECT 1 FROM cohort_members m WHERE m."cohortId" = ${cohortId} AND m."userId" = i."userId")
      ORDER BY i."pagaEm" NULLS LAST, i."criadoEm", i.id LIMIT 1 FOR UPDATE OF i SKIP LOCKED`;
    if (!primeiro) return { ok: false as const, motivo: "fila-vazia" as Recusa };
    await matricular(tx, turma, primeiro.userId);
    return { ok: true as const, turma, userId: primeiro.userId };
  });
}

/** Grava os dados de uma turma que já existe, sem deixar o limite ficar abaixo de quem está nela. */
export function alterarTurma(banco: Banco, cohortId: string, dados: Prisma.CohortUncheckedUpdateInput & { vagas: number | null }) {
  return comTurmaTravada(banco, cohortId, async (tx, turma) => {
    if (!turma) return { ok: false as const, inscritos: 0 };
    const ocupadas = turma._count.membros + turma._count.inscricoes;
    if (dados.vagas !== null && ocupadas > dados.vagas) return { ok: false as const, inscritos: ocupadas };
    await tx.cohort.update({ where: { id: cohortId }, data: dados });
    return { ok: true as const, inscritos: turma._count.membros };
  });
}

type Pessoa = { id: string; nome: string; email: string; telefone: string | null; maioridadeConfirmadaEm: Date | null };

const inscricao = (p: Pessoa) => ({
  userId: p.id,
  nome: p.nome,
  email: p.email,
  telefone: p.telefone,
  listaDeEspera: true,
  // Quem chama confere a caixa "tenho 18 anos" antes.
  maioridadeConfirmadaEm: p.maioridadeConfirmadaEm ?? new Date(),
  aceiteEm: new Date(),
});

const duplicada = (e: unknown) => (e as { code?: string }).code === "P2002";

/** Fila de uma turma com inscrições abertas e sem vaga. */
export async function esperarTurma(banco: Banco, cohortId: string, pessoa: Pessoa) {
  try {
    return await comTurmaTravada(banco, cohortId, async (tx, turma) => {
      if (!turma || turma.situacao !== "INSCRICOES_ABERTAS") return { ok: false as const, motivo: "nao-existe" as Recusa };
      if (await tx.cohortMember.findUnique({ where: { cohortId_userId: { cohortId, userId: pessoa.id } } })) return { ok: false as const, motivo: "ja-na-turma" as Recusa };
      if (!lotada(turma) && !(await esperando(tx, cohortId))) return { ok: false as const, motivo: "com-vaga" as Recusa };
      await tx.inscricao.create({ data: { ...inscricao(pessoa), cohortId, fila: cohortId, modalidade: turma.modalidade, cidade: turma.cidade } });
      return { ok: true as const };
    });
  } catch (e) {
    if (duplicada(e)) return { ok: false as const, motivo: "ja-na-fila" as Recusa };
    throw e;
  }
}

/** Fila de uma cidade que ainda não tem turma com inscrições abertas. */
export async function esperarCidade(banco: Banco, cidade: string, uf: string, pessoa: Pessoa) {
  const fila = filaDaCidade(cidade, uf);
  const abertas = await banco.cohort.findMany({ where: { situacao: "INSCRICOES_ABERTAS", modalidade: { not: "ONLINE" }, uf: uf.toUpperCase() }, select: { cidade: true, uf: true } });
  if (abertas.some((t) => t.cidade && filaDaCidade(t.cidade, t.uf!) === fila)) return { ok: false as const, motivo: "com-vaga" as Recusa };
  try {
    await banco.inscricao.create({ data: { ...inscricao(pessoa), fila, modalidade: "PRESENCIAL", cidade } });
    return { ok: true as const };
  } catch (e) {
    if (duplicada(e)) return { ok: false as const, motivo: "ja-na-fila" as Recusa };
    throw e;
  }
}
