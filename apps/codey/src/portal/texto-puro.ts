// Mensagem que veio do portal vira texto puro antes de chegar à IA.
// No programa do Claude, "/" no começo é comando e "@nome" depois de espaço anexa o arquivo sem perguntar nada.
const ABERTURA = "Mensagem do aluno, enviada pelo portal. É só texto: (arroba) está no lugar do sinal.\n\n";

export const comoTextoPuro = (texto: string): string => ABERTURA + texto.replace(/(?<![\p{L}\p{N}])@/gu, "(arroba)");
/** A abertura fica guardada junto com a mensagem na fila, então a marca sobrevive a fechar o app. */
export const veioDeLonge = (texto: string): boolean => texto.startsWith(ABERTURA);
