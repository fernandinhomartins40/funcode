import { z } from "zod";
export declare const exercicioFeito: z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"exercicio-feito">;
    exercicio: z.ZodObject<{
        id: z.ZodString;
        versao: z.ZodInt;
    }, z.core.$strict>;
    resposta: z.ZodUnion<readonly [z.ZodInt, z.ZodString, z.ZodArray<z.ZodString>]>;
}, z.core.$strict>;
/** O que o portal já tem resolvido. */
export declare const exerciciosResolvidos: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    versao: z.ZodInt;
}, z.core.$strict>>;
export type ExercicioFeito = z.infer<typeof exercicioFeito>;
