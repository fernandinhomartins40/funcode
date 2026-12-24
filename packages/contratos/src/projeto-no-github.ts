import { z } from "zod";
import { nomeProjeto } from "./ponte.js";

/** Dono: até 39 letras, números e traços (contas de empresa usam "_"). Nome: o que o GitHub aceita num repositório. */
export const donoDoGithub = z.string().regex(/^[A-Za-z0-9](?:[A-Za-z0-9_-]{0,38})$/);
export const nomeDeRepositorio = z
  .string()
  .regex(/^[A-Za-z0-9._-]{1,100}$/, "Use letras sem acento, números, ponto e traço")
  .refine((n) => !/^\.+$/.test(n) && !/\.(git|wiki|atom)$/i.test(n), "Este nome é reservado pelo GitHub");

/** Lê `https://github.com/dono/nome`, com ou sem `.git` no fim. Outro site, senha no endereço ou caminho a mais: nulo. */
export function lerRepositorio(endereco: unknown): { dono: string; nome: string } | null {
  const partes = typeof endereco === "string" ? /^https:\/\/github\.com\/([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/.exec(endereco.trim()) : null;
  if (!partes || !donoDoGithub.safeParse(partes[1]).success || !nomeDeRepositorio.safeParse(partes[2]).success) return null;
  return { dono: partes[1]!, nome: partes[2]! };
}
export const enderecoDoRepositorio = (r: { dono: string; nome: string }): string => `https://github.com/${r.dono}/${r.nome}`;

/** O endereço do repositório de um projeto, do Codey para o portal, por HTTP. Só o link: nunca arquivo, frase ou nome de arquivo. */
export const projetoNoGithub = z.strictObject({
  versao: z.literal(1),
  tipo: z.literal("projeto-no-github"),
  projeto: nomeProjeto,
  /** Exatamente a forma que `enderecoDoRepositorio` monta. */
  github: z
    .string()
    .max(160)
    .refine((e) => {
      const r = lerRepositorio(e);
      return !!r && enderecoDoRepositorio(r) === e;
    }, "Use https://github.com/dono/nome"),
});
export type ProjetoNoGithub = z.infer<typeof projetoNoGithub>;
