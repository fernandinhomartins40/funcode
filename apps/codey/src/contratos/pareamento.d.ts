import { z } from "zod";
/** Sem I, L, O: ninguém confunde ao copiar da tela. */
export declare const LETRAS_DO_CODIGO = "ABCDEFGHJKMNPQRSTUVWXYZ";
export declare const TAMANHO_DO_CODIGO = 8;
export declare const VALIDADE_DO_CODIGO_MS: number;
/** A chave nasce no PC e não sai do cofre dele: ao portal vai só o SHA-256, em hexadecimal. */
export declare const chaveAparelho: z.ZodString;
export declare const pedidoDePareamento: z.ZodObject<{
    nomePc: z.ZodString;
    chaveHash: z.ZodString;
}, z.core.$strict>;
/** O código como a pessoa digitou (minúscula, espaço, traço), ou nulo se não pode ser um. */
export declare function lerCodigo(digitado: string): string | null;
