import { z } from "zod";
export declare const modelo: z.ZodEnum<{
    "api-postgres": "api-postgres";
    "app-tarefas": "app-tarefas";
    "jogo-nave": "jogo-nave";
    "mundo-3d": "mundo-3d";
    pagina: "pagina";
    quiz: "quiz";
}>;
/**
 * Arquivo dentro do projeto, com "/" entre as pastas. Recusa caminho absoluto, "..", unidade e dispositivo do Windows
 * e arquivos conhecidos de segredo.
 * Quem abre o arquivo ainda precisa conferir atalhos (links) que saiam do projeto.
 */
export declare const arquivoDoProjeto: z.ZodString;
/** Como o Codey sabe que o passo foi feito. */
export declare const prova: z.ZodDiscriminatedUnion<[z.ZodObject<{
    tipo: z.ZodLiteral<"abriu">;
    onde: z.ZodEnum<{
        codigo: "codigo";
        historico: "historico";
        painel: "painel";
        projeto: "projeto";
    }>;
}, z.core.$strict>, z.ZodObject<{
    tipo: z.ZodLiteral<"valor-mudou">;
    chave: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    tipo: z.ZodLiteral<"arquivo-contem">;
    arquivo: z.ZodString;
    texto: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    tipo: z.ZodLiteral<"portao-verde">;
}, z.core.$strict>, z.ZodObject<{
    tipo: z.ZodLiteral<"salvou-github">;
}, z.core.$strict>, z.ZodObject<{
    tipo: z.ZodLiteral<"publicou">;
}, z.core.$strict>, z.ZodObject<{
    tipo: z.ZodLiteral<"marcou">;
}, z.core.$strict>], "tipo">;
export declare const passo: z.ZodObject<{
    titulo: z.ZodString;
    fazer: z.ZodString;
    porque: z.ZodString;
    dica: z.ZodString;
    pedidoPronto: z.ZodNullable<z.ZodString>;
    prova: z.ZodDiscriminatedUnion<[z.ZodObject<{
        tipo: z.ZodLiteral<"abriu">;
        onde: z.ZodEnum<{
            codigo: "codigo";
            historico: "historico";
            painel: "painel";
            projeto: "projeto";
        }>;
    }, z.core.$strict>, z.ZodObject<{
        tipo: z.ZodLiteral<"valor-mudou">;
        chave: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        tipo: z.ZodLiteral<"arquivo-contem">;
        arquivo: z.ZodString;
        texto: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        tipo: z.ZodLiteral<"portao-verde">;
    }, z.core.$strict>, z.ZodObject<{
        tipo: z.ZodLiteral<"salvou-github">;
    }, z.core.$strict>, z.ZodObject<{
        tipo: z.ZodLiteral<"publicou">;
    }, z.core.$strict>, z.ZodObject<{
        tipo: z.ZodLiteral<"marcou">;
    }, z.core.$strict>], "tipo">;
}, z.core.$strict>;
export declare const missao: z.ZodObject<{
    id: z.ZodString;
    versao: z.ZodInt;
    titulo: z.ZodString;
    modelo: z.ZodEnum<{
        "api-postgres": "api-postgres";
        "app-tarefas": "app-tarefas";
        "jogo-nave": "jogo-nave";
        "mundo-3d": "mundo-3d";
        pagina: "pagina";
        quiz: "quiz";
    }>;
    passos: z.ZodArray<z.ZodObject<{
        titulo: z.ZodString;
        fazer: z.ZodString;
        porque: z.ZodString;
        dica: z.ZodString;
        pedidoPronto: z.ZodNullable<z.ZodString>;
        prova: z.ZodDiscriminatedUnion<[z.ZodObject<{
            tipo: z.ZodLiteral<"abriu">;
            onde: z.ZodEnum<{
                codigo: "codigo";
                historico: "historico";
                painel: "painel";
                projeto: "projeto";
            }>;
        }, z.core.$strict>, z.ZodObject<{
            tipo: z.ZodLiteral<"valor-mudou">;
            chave: z.ZodString;
        }, z.core.$strict>, z.ZodObject<{
            tipo: z.ZodLiteral<"arquivo-contem">;
            arquivo: z.ZodString;
            texto: z.ZodString;
        }, z.core.$strict>, z.ZodObject<{
            tipo: z.ZodLiteral<"portao-verde">;
        }, z.core.$strict>, z.ZodObject<{
            tipo: z.ZodLiteral<"salvou-github">;
        }, z.core.$strict>, z.ZodObject<{
            tipo: z.ZodLiteral<"publicou">;
        }, z.core.$strict>, z.ZodObject<{
            tipo: z.ZodLiteral<"marcou">;
        }, z.core.$strict>], "tipo">;
    }, z.core.$strict>>;
    exercicios: z.ZodArray<z.ZodString>;
}, z.core.$strict>;
export type Modelo = z.infer<typeof modelo>;
export type Prova = z.infer<typeof prova>;
export type Passo = z.infer<typeof passo>;
export type Missao = z.infer<typeof missao>;
