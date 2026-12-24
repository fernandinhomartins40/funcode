import { z } from "zod";
export declare const semInvisiveis: (texto: string) => string;
export declare const semIgnoraveis: (texto: string) => string;
/** Texto com quebras de linha, nunca vazio, com tamanho máximo em caracteres (unidades UTF-16). */
export declare const texto: (maximo: number) => z.ZodString;
/** Texto de uma linha só: títulos, rótulos e nomes. */
export declare const linha: (maximo: number) => z.ZodString;
/** Contador que começa em 1: versões, passos e linhas de código. */
export declare const contador: (maximo: number) => z.ZodInt;
export declare const versao: z.ZodInt;
export declare const MAXIMO_PASSOS = 20;
/** Semana 01 a 12. Ex.: s07-m1. */
export declare const idMissao: z.ZodString;
export declare const idExercicio: z.ZodString;
/** Nome da constante exportada em ajustes.js. Vira código, então só aceita nome simples e que não seja da linguagem. */
export declare const chaveAjuste: z.ZodString;
export declare const semRepetir: (itens: readonly unknown[]) => boolean;
