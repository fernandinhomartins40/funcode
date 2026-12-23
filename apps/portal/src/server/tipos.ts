export type Resultado = { ok: boolean; mensagem: string };
export type ResultadoTurma = Resultado & { cohortId?: string };
