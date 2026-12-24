/** Aula que o professor esqueceu aberta deixa de valer depois disto: o celular passa a mostrar o resumo. */
export const VENCE_MS = 12 * 60 * 60_000;

export const aoVivo = (s: { iniciadaEm: Date; encerradaEm: Date | null }) => !s.encerradaEm && s.iniciadaEm.getTime() > Date.now() - VENCE_MS;
