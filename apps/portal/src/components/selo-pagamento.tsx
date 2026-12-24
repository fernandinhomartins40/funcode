import type { StatusPagamento } from "@funcode/db";
import { SITUACAO_PAGAMENTO } from "@/lib/texto";

const COR: Record<StatusPagamento, string> = { PENDENTE: "selo-alerta", PAGO: "selo-lima", ATRASADO: "selo-perigo", CANCELADO: "selo", ESTORNADO: "selo", CONTESTADO: "selo-perigo" };

export const SeloPagamento = ({ status }: { status: StatusPagamento }) => <span className={COR[status]}>{SITUACAO_PAGAMENTO[status]}</span>;
