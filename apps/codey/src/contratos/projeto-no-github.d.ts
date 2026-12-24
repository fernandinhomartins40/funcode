import { z } from "zod";
/** Dono: até 39 letras, números e traços (contas de empresa usam "_"). Nome: o que o GitHub aceita num repositório. */
export declare const donoDoGithub: z.ZodString;
export declare const nomeDeRepositorio: z.ZodString;
/** Lê `https://github.com/dono/nome`, com ou sem `.git` no fim. Outro site, senha no endereço ou caminho a mais: nulo. */
export declare function lerRepositorio(endereco: unknown): {
    dono: string;
    nome: string;
} | null;
export declare const enderecoDoRepositorio: (r: {
    dono: string;
    nome: string;
}) => string;
/** O endereço do repositório de um projeto, do Codey para o portal, por HTTP. Só o link: nunca arquivo, frase ou nome de arquivo. */
export declare const projetoNoGithub: z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"projeto-no-github">;
    projeto: z.ZodString;
    github: z.ZodString;
}, z.core.$strict>;
export type ProjetoNoGithub = z.infer<typeof projetoNoGithub>;
