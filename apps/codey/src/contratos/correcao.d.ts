import type { Exercicio } from "./exercicio.js";
/** Caça ao erro: o número da linha (começa em 1). Escolha: a opção. Ordene: os itens na ordem montada. */
export type RespostaDeExercicio = number | string | string[];
export declare function respostaCerta(e: Exercicio): RespostaDeExercicio;
/** A resposta conferida, ou nulo quando o que chegou não tem a forma deste exercício. */
export declare function conferirResposta(e: Exercicio, r: unknown): {
    resposta: RespostaDeExercicio;
    correta: boolean;
} | null;
