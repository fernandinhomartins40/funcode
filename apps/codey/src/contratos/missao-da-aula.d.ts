import { z } from "zod";
/** Identifica esta missão nesta aula. Opaco para o Codey. */
export declare const idConvite: z.ZodString;
export declare const conviteDaAula: z.ZodObject<{
    id: z.ZodString;
    missao: z.ZodObject<{
        id: z.ZodString;
        versao: z.ZodInt;
    }, z.core.$strict>;
    resposta: z.ZodNullable<z.ZodEnum<{
        comecou: "comecou";
        recusou: "recusou";
    }>>;
    ajuda: z.ZodNullable<z.ZodObject<{
        passo: z.ZodInt;
        situacao: z.ZodEnum<{
            aberta: "aberta";
            atendida: "atendida";
        }>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type ConviteDaAula = z.infer<typeof conviteDaAula>;
/** `aula`: há uma aula ao vivo da turma. Serve só para o Codey perguntar mais vezes. */
export declare const aulaParaOCodey: z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"aula">;
    aula: z.ZodBoolean;
    convite: z.ZodNullable<z.ZodObject<{
        id: z.ZodString;
        missao: z.ZodObject<{
            id: z.ZodString;
            versao: z.ZodInt;
        }, z.core.$strict>;
        resposta: z.ZodNullable<z.ZodEnum<{
            comecou: "comecou";
            recusou: "recusou";
        }>>;
        ajuda: z.ZodNullable<z.ZodObject<{
            passo: z.ZodInt;
            situacao: z.ZodEnum<{
                aberta: "aberta";
                atendida: "atendida";
            }>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type AulaParaOCodey = z.infer<typeof aulaParaOCodey>;
export declare const doCodeyParaAula: z.ZodDiscriminatedUnion<[z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"resposta-ao-convite">;
    convite: z.ZodString;
    resposta: z.ZodEnum<{
        comecou: "comecou";
        recusou: "recusou";
    }>;
}, z.core.$strict>, z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"pedir-ajuda">;
    convite: z.ZodString;
    passo: z.ZodInt;
}, z.core.$strict>, z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"cancelar-ajuda">;
    convite: z.ZodString;
}, z.core.$strict>], "tipo">;
export type DoCodeyParaAula = z.infer<typeof doCodeyParaAula>;
