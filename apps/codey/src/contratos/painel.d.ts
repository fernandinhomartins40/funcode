import { z } from "zod";
export declare const controle: z.ZodDiscriminatedUnion<[z.ZodObject<{
    chave: z.ZodString;
    rotulo: z.ZodString;
    explicacao: z.ZodString;
    tipo: z.ZodLiteral<"numero">;
    minimo: z.ZodNumber;
    maximo: z.ZodNumber;
    passo: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    chave: z.ZodString;
    rotulo: z.ZodString;
    explicacao: z.ZodString;
    tipo: z.ZodLiteral<"cor">;
}, z.core.$strict>, z.ZodObject<{
    chave: z.ZodString;
    rotulo: z.ZodString;
    explicacao: z.ZodString;
    tipo: z.ZodLiteral<"texto">;
    tamanhoMaximo: z.ZodInt;
}, z.core.$strict>, z.ZodObject<{
    chave: z.ZodString;
    rotulo: z.ZodString;
    explicacao: z.ZodString;
    tipo: z.ZodLiteral<"liga-desliga">;
}, z.core.$strict>, z.ZodObject<{
    chave: z.ZodString;
    rotulo: z.ZodString;
    explicacao: z.ZodString;
    tipo: z.ZodLiteral<"escolha">;
    opcoes: z.ZodArray<z.ZodString>;
}, z.core.$strict>], "tipo">;
/** painel.json de cada modelo. */
export declare const painel: z.ZodObject<{
    versao: z.ZodInt;
    controles: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
        chave: z.ZodString;
        rotulo: z.ZodString;
        explicacao: z.ZodString;
        tipo: z.ZodLiteral<"numero">;
        minimo: z.ZodNumber;
        maximo: z.ZodNumber;
        passo: z.ZodNumber;
    }, z.core.$strict>, z.ZodObject<{
        chave: z.ZodString;
        rotulo: z.ZodString;
        explicacao: z.ZodString;
        tipo: z.ZodLiteral<"cor">;
    }, z.core.$strict>, z.ZodObject<{
        chave: z.ZodString;
        rotulo: z.ZodString;
        explicacao: z.ZodString;
        tipo: z.ZodLiteral<"texto">;
        tamanhoMaximo: z.ZodInt;
    }, z.core.$strict>, z.ZodObject<{
        chave: z.ZodString;
        rotulo: z.ZodString;
        explicacao: z.ZodString;
        tipo: z.ZodLiteral<"liga-desliga">;
    }, z.core.$strict>, z.ZodObject<{
        chave: z.ZodString;
        rotulo: z.ZodString;
        explicacao: z.ZodString;
        tipo: z.ZodLiteral<"escolha">;
        opcoes: z.ZodArray<z.ZodString>;
    }, z.core.$strict>], "tipo">>;
}, z.core.$strict>;
export type Controle = z.infer<typeof controle>;
export type Painel = z.infer<typeof painel>;
