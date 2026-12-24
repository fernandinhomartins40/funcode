import { z } from "zod";
/** O endereço que a Cloudflare dá a cada site do Pages: `https://nome.pages.dev`, e mais nada. */
export declare const enderecoPublicado: z.ZodString;
/** Onde o projeto está no ar, do Codey para o portal, por HTTP. Só o link: nunca arquivo nem lista de arquivos. Nulo: saiu do ar. */
export declare const projetoPublicado: z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"projeto-publicado">;
    projeto: z.ZodString;
    endereco: z.ZodNullable<z.ZodString>;
}, z.core.$strict>;
export type ProjetoPublicado = z.infer<typeof projetoPublicado>;
