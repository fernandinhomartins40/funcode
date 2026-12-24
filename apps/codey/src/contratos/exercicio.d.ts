import { z } from "zod";
/** Marca o espaço a preencher no exercício "complete". */
export declare const LACUNA = "____";
/** O aluno toca na linha errada. A contagem começa em 1, como no editor. */
export declare const cacaAoErro: z.ZodObject<{
    id: z.ZodString;
    versao: z.ZodInt;
    enunciado: z.ZodString;
    explicacao: z.ZodString;
    dica: z.ZodString;
    tipo: z.ZodLiteral<"caca-ao-erro">;
    codigo: z.ZodString;
    linhaErrada: z.ZodInt;
}, z.core.$strict>;
/** Escolha entre opções. Sem código (null), serve para perguntas de conceito. */
export declare const prevejaOResultado: z.ZodObject<{
    id: z.ZodString;
    versao: z.ZodInt;
    enunciado: z.ZodString;
    explicacao: z.ZodString;
    dica: z.ZodString;
    tipo: z.ZodLiteral<"preveja-o-resultado">;
    codigo: z.ZodNullable<z.ZodString>;
    opcoes: z.ZodArray<z.ZodString>;
    correta: z.ZodString;
}, z.core.$strict>;
/** O código tem uma lacuna (____) e o aluno escolhe o que entra nela. */
export declare const complete: z.ZodObject<{
    id: z.ZodString;
    versao: z.ZodInt;
    enunciado: z.ZodString;
    explicacao: z.ZodString;
    dica: z.ZodString;
    tipo: z.ZodLiteral<"complete">;
    codigo: z.ZodString;
    opcoes: z.ZodArray<z.ZodString>;
    correta: z.ZodString;
}, z.core.$strict>;
/** Os itens ficam no arquivo na ordem certa. Quem mostra embaralha. */
export declare const ordene: z.ZodObject<{
    id: z.ZodString;
    versao: z.ZodInt;
    enunciado: z.ZodString;
    explicacao: z.ZodString;
    dica: z.ZodString;
    tipo: z.ZodLiteral<"ordene">;
    itens: z.ZodArray<z.ZodString>;
}, z.core.$strict>;
export declare const exercicio: z.ZodDiscriminatedUnion<[z.ZodObject<{
    id: z.ZodString;
    versao: z.ZodInt;
    enunciado: z.ZodString;
    explicacao: z.ZodString;
    dica: z.ZodString;
    tipo: z.ZodLiteral<"caca-ao-erro">;
    codigo: z.ZodString;
    linhaErrada: z.ZodInt;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    versao: z.ZodInt;
    enunciado: z.ZodString;
    explicacao: z.ZodString;
    dica: z.ZodString;
    tipo: z.ZodLiteral<"preveja-o-resultado">;
    codigo: z.ZodNullable<z.ZodString>;
    opcoes: z.ZodArray<z.ZodString>;
    correta: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    versao: z.ZodInt;
    enunciado: z.ZodString;
    explicacao: z.ZodString;
    dica: z.ZodString;
    tipo: z.ZodLiteral<"complete">;
    codigo: z.ZodString;
    opcoes: z.ZodArray<z.ZodString>;
    correta: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    versao: z.ZodInt;
    enunciado: z.ZodString;
    explicacao: z.ZodString;
    dica: z.ZodString;
    tipo: z.ZodLiteral<"ordene">;
    itens: z.ZodArray<z.ZodString>;
}, z.core.$strict>], "tipo">;
export type Exercicio = z.infer<typeof exercicio>;
