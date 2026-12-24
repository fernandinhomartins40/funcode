import { prisma, type Prisma } from "@funcode/db";

// Consultas de inscrição e pagamento. Quem chama já passou pela guarda.

const comProvedor: Prisma.PaymentWhereInput = { provedor: { not: null } };

export const FILTROS_INSCRICAO = {
  todas: "Todas",
  aguardando: "Aguardando",
  pagas: "Pagas",
  "sem-vaga": "Pagas sem vaga",
  problema: "Precisam da equipe",
  encerradas: "Encerradas",
} as const;
export type FiltroInscricao = keyof typeof FILTROS_INSCRICAO;

export function ondeInscricoes(filtro: FiltroInscricao): Prisma.PaymentWhereInput {
  const e = (w: Prisma.PaymentWhereInput) => ({ AND: [comProvedor, w] });
  switch (filtro) {
    case "aguardando":
      return e({ status: "PENDENTE" });
    case "pagas":
      return e({ status: "PAGO" });
    case "sem-vaga":
      // Pagou por uma turma e não está em nenhuma.
      return e({ status: "PAGO", problema: null, inscricao: { OR: [{ modalidade: { not: "ONLINE" } }, { cohortId: { not: null } }] }, user: { membroTurmas: { none: {} } } });
    case "problema":
      return e({ OR: [{ problema: { not: null } }, { status: "CONTESTADO" }] });
    case "encerradas":
      return e({ status: { in: ["ATRASADO", "CANCELADO", "ESTORNADO"] } });
    default:
      return comProvedor;
  }
}

export async function contarInscricoes() {
  const filtros = Object.keys(FILTROS_INSCRICAO) as FiltroInscricao[];
  const contas = await Promise.all(filtros.map((f) => prisma.payment.count({ where: ondeInscricoes(f) })));
  return Object.fromEntries(filtros.map((f, i) => [f, contas[i]!])) as Record<FiltroInscricao, number>;
}

/** A cobrança que a pessoa ainda não pagou. */
export const pedidoAberto = (userId: string) =>
  prisma.payment.findFirst({ where: { userId, status: "PENDENTE", ...comProvedor, gatewayId: { not: null } }, orderBy: { criadoEm: "desc" }, select: { id: true } });
