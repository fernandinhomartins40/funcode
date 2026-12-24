/** Aula que o professor esqueceu aberta deixa de valer depois disto: o celular passa a mostrar o resumo. */
export const VENCE_MS = 12 * 60 * 60_000;

export const aoVivo = (s: { iniciadaEm: Date; encerradaEm: Date | null }) => !s.encerradaEm && s.iniciadaEm.getTime() > Date.now() - VENCE_MS;

/** "Travou" no painel do professor: pediu ajuda, ou começou e está há tantos minutos sem fechar um passo. */
export const PARADO_MIN = 10;
