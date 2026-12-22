import { z } from "zod";

// Controles de terminal e marcas que invertem a direção do texto (serviriam para disfarçar um pedido).
const INVISIVEIS = "\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F-\\u009F\\u202A-\\u202E\\u2066-\\u2069";
const SEM_INVISIVEIS = new RegExp(`^[^${INVISIVEIS}]*$`);
const TODOS_INVISIVEIS = new RegExp(`[${INVISIVEIS}]`, "g");

export const semInvisiveis = (texto: string): string => texto.replace(TODOS_INVISIVEIS, "");

/**
 * Não aparecem na tela, mas são aceitos: emoji composto usa alguns, e texto colado da internet traz outros.
 * Por isso quem procura algo proibido precisa olhar também o texto sem eles.
 */
const IGNORAVEIS = /[\p{Default_Ignorable_Code_Point}\p{Cf}\u2800]/gu;
export const semIgnoraveis = (texto: string): string => texto.replace(IGNORAVEIS, "");
const VISIVEL = /[^\s\p{Default_Ignorable_Code_Point}\p{Cf}\u2800]/u;

/** Texto com quebras de linha, nunca vazio, com tamanho máximo em caracteres (unidades UTF-16). */
export const texto = (maximo: number) =>
  z
    .string()
    .max(maximo)
    .regex(VISIVEL, "Texto vazio")
    .regex(SEM_INVISIVEIS, "Caractere de controle não permitido");

/** Texto de uma linha só: títulos, rótulos e nomes. */
export const linha = (maximo: number) => texto(maximo).regex(/^[^\r\n\t\u2028\u2029]*$/, "Use uma linha só");

/** Contador que começa em 1: versões, passos e linhas de código. */
export const contador = (maximo: number) => z.int().min(1).max(maximo);
export const versao = contador(9999);

export const MAXIMO_PASSOS = 20;

/** Semana 01 a 12. Ex.: s07-m1. */
export const idMissao = z.string().regex(/^s(0[1-9]|1[0-2])-m[1-9][0-9]?$/, "Use o formato s07-m1");
export const idExercicio = z.string().regex(/^s(0[1-9]|1[0-2])-e[1-9][0-9]?$/, "Use o formato s07-e1");

const RESERVADAS = new Set(
  (
    "arguments await break case catch class const continue debugger default delete do else enum eval export extends " +
    "false finally for function if implements import in instanceof interface let new null package private protected " +
    "public return static super switch this throw true try typeof undefined var void while with yield"
  ).split(" "),
);

/** Nome da constante exportada em ajustes.js. Vira código, então só aceita nome simples e que não seja da linguagem. */
export const chaveAjuste = z
  .string()
  .max(40)
  .regex(/^[a-z][A-Za-z0-9]*$/, "Use letras e números, começando por minúscula")
  .refine((chave) => !RESERVADAS.has(chave), "Palavra reservada do JavaScript");

export const semRepetir = (itens: readonly unknown[]): boolean => new Set(itens).size === itens.length;
