import { z } from "zod";
import { type Leitura } from "./ponte.js";
/** Nome do subprotocolo do WebSocket da tela. O bilhete vai em um segundo item, `bilhete.<valor>`. */
export declare const PROTOCOLO_TELA = "funcode.v1";
export declare const mensagemDaTela: z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"comando">;
    envio: z.ZodInt;
    aparelho: z.ZodString;
    mensagem: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
}, z.core.$strict>;
export declare const mensagemParaTela: z.ZodDiscriminatedUnion<[z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"aparelhos">;
    aparelhos: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        nome: z.ZodString;
        ligado: z.ZodBoolean;
        ultimoContato: z.ZodNullable<z.ZodISODateTime>;
        situacao: z.ZodNullable<z.ZodObject<{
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
        }, z.core.$strict>>;
        pedido: z.ZodNullable<z.ZodObject<{
            versao: z.ZodLiteral<1>;
            tipo: z.ZodLiteral<"pedido">;
            pedido: z.ZodUUID;
            acao: z.ZodEnum<{
                "mudar-arquivo": "mudar-arquivo";
                outra: "outra";
                "rodar-comando": "rodar-comando";
            }>;
            resumo: z.ZodString;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"do-aparelho">;
    aparelho: z.ZodString;
    mensagem: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
}, z.core.$strict>, z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"enviado">;
    envio: z.ZodInt;
}, z.core.$strict>, z.ZodObject<{
    versao: z.ZodLiteral<1>;
    tipo: z.ZodLiteral<"recusado">;
    envio: z.ZodNullable<z.ZodInt>;
    motivo: z.ZodEnum<{
        "aparelho-desligado": "aparelho-desligado";
        devagar: "devagar";
        "mensagem-invalida": "mensagem-invalida";
        "tente-de-novo": "tente-de-novo";
    }>;
}, z.core.$strict>], "tipo">;
export type MensagemDaTela = z.infer<typeof mensagemDaTela>;
export type MensagemParaTela = z.infer<typeof mensagemParaTela>;
/** Uso no servidor da ponte: lê o que a tela mandou. */
export declare const lerDaTela: (bruto: string | Uint8Array) => Leitura<MensagemDaTela>;
