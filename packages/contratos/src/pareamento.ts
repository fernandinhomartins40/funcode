// Ligar um computador à conta: rotas HTTP do portal, fora da lista de mensagens da ponte.
import { z } from "zod";
import { linha } from "./comum.js";

/** Sem I, L, O: ninguém confunde ao copiar da tela. */
export const LETRAS_DO_CODIGO = "ABCDEFGHJKMNPQRSTUVWXYZ";
export const TAMANHO_DO_CODIGO = 8;
export const VALIDADE_DO_CODIGO_MS = 10 * 60_000;

/** A chave nasce no PC e não sai do cofre dele: ao portal vai só o SHA-256, em hexadecimal. */
export const chaveAparelho = z.string().regex(/^fcd_[A-Za-z0-9_-]{43}$/);
export const pedidoDePareamento = z.strictObject({
  nomePc: linha(60),
  chaveHash: z.string().regex(/^[0-9a-f]{64}$/),
});

/** O código como a pessoa digitou (minúscula, espaço, traço), ou nulo se não pode ser um. */
export function lerCodigo(digitado: string): string | null {
  const limpo = digitado.slice(0, 40).toUpperCase().replace(/[\s-]/g, "");
  return limpo.length === TAMANHO_DO_CODIGO && [...limpo].every((l) => LETRAS_DO_CODIGO.includes(l)) ? limpo : null;
}
