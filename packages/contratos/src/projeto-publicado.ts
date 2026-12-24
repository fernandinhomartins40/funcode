import { z } from "zod";
import { nomeProjeto } from "./ponte.js";

/** O endereço que a Cloudflare dá a cada site do Pages: `https://nome.pages.dev`, e mais nada. */
export const enderecoPublicado = z
  .string()
  .max(90)
  .regex(/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.pages\.dev$/, "Use https://nome.pages.dev");

/** Onde o projeto está no ar, do Codey para o portal, por HTTP. Só o link: nunca arquivo nem lista de arquivos. Nulo: saiu do ar. */
export const projetoPublicado = z.strictObject({
  versao: z.literal(1),
  tipo: z.literal("projeto-publicado"),
  projeto: nomeProjeto,
  endereco: enderecoPublicado.nullable(),
});
export type ProjetoPublicado = z.infer<typeof projetoPublicado>;
