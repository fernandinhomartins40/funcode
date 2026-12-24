import { z } from "zod";
export declare const VERSAO_PONTE = 1;
/** Tamanho do texto bruto, em bytes, conferido antes do JSON.parse. Vale nos dois sentidos. */
export declare const MAXIMO_BYTES_MENSAGEM: number;
export declare const MAXIMO_FALA = 2000;
export declare const MAXIMO_RESUMO_PEDIDO = 300;
/** Prepara um texto da conversa para `fala` ou `pedido`. Pode voltar vazio: aí não há o que mandar. */
export declare function limparParaNuvem(original: string, maximo?: number): string;
/** Só o nome. Barra, dois-pontos e afins são recusados para uma pasta não passar por nome. */
export declare const nomeProjeto: z.ZodString;
export declare const mensagemDoCodey: z.ZodDiscriminatedUnion<[z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"situacao">;
    projeto: z.ZodNullable<z.ZodString>;
    missao: z.ZodNullable<z.ZodObject<{
        id: z.ZodString;
        versao: z.ZodInt;
        passo: z.ZodInt;
    }, z.core.$strict>>;
    ia: z.ZodEnum<{
        erro: "erro";
        "esperando-permissao": "esperando-permissao";
        pausada: "pausada";
        pronta: "pronta";
        trabalhando: "trabalhando";
    }>;
}, z.core.$strict>, z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"fala">;
    autor: z.ZodEnum<{
        aluno: "aluno";
        ia: "ia";
    }>;
    texto: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"pedido">;
    pedido: z.ZodUUID;
    acao: z.ZodEnum<{
        "mudar-arquivo": "mudar-arquivo";
        outra: "outra";
        "rodar-comando": "rodar-comando";
    }>;
    resumo: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"passo-feito">;
    projeto: z.ZodString;
    missao: z.ZodObject<{
        id: z.ZodString;
        versao: z.ZodInt;
        passo: z.ZodInt;
    }, z.core.$strict>;
    comGuia: z.ZodBoolean;
    feitoEm: z.ZodISODateTime;
}, z.core.$strict>], "tipo">;
export declare const mensagemDaNuvem: z.ZodDiscriminatedUnion<[z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"responder-pedido">;
    pedido: z.ZodUUID;
    resposta: z.ZodEnum<{
        negar: "negar";
        permitir: "permitir";
    }>;
}, z.core.$strict>, z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"mandar-mensagem">;
    projeto: z.ZodString;
    texto: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"parar">;
    projeto: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"abrir-missao">;
    missao: z.ZodObject<{
        id: z.ZodString;
        versao: z.ZodInt;
    }, z.core.$strict>;
}, z.core.$strict>], "tipo">;
export type MensagemDoCodey = z.infer<typeof mensagemDoCodey>;
export type MensagemDaNuvem = z.infer<typeof mensagemDaNuvem>;
/** O motivo nunca traz pedaço da mensagem, para poder ir ao log. */
export type MotivoRecusa = "grande-demais" | "json-invalido" | "versao-desconhecida" | "mensagem-invalida";
export type Leitura<T> = {
    ok: true;
    mensagem: T;
} | {
    ok: false;
    motivo: MotivoRecusa;
};
/** Uso interno dos contratos: quem recebe mensagem chama uma das funções `lerDo...` ou `lerDa...`. */
export declare function ler<T>(esquema: z.ZodType<T>, bruto: string | Uint8Array): Leitura<T>;
/** Uso no servidor da ponte: lê o que o Codey mandou. */
export declare const lerDoCodey: (bruto: string | Uint8Array) => Leitura<MensagemDoCodey>;
/** Uso no Codey: lê o que a nuvem mandou. */
export declare const lerDaNuvem: (bruto: string | Uint8Array) => Leitura<MensagemDaNuvem>;
