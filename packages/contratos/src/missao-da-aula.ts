import { z } from "zod";
import { contador, idMissao, MAXIMO_PASSOS, versao } from "./comum.js";

// A missão que o professor abre para a turma na aula ao vivo. O Codey pergunta por HTTP, com a chave do aparelho.
// O portal só diz qual missão é: o texto dela vem do catálogo do instalador, e nada começa sem o clique do aluno.
// Do Codey para o portal vão só a resposta ao convite e, no pedido de ajuda, o passo. Sem texto, projeto ou arquivo.

/** Identifica esta missão nesta aula. Opaco para o Codey. */
export const idConvite = z.string().regex(/^[a-z0-9]{10,40}$/);

export const conviteDaAula = z.strictObject({
  id: idConvite,
  missao: z.strictObject({ id: idMissao, versao }),
  resposta: z.enum(["comecou", "recusou"]).nullable(),
  ajuda: z.strictObject({ passo: contador(MAXIMO_PASSOS), situacao: z.enum(["aberta", "atendida"]) }).nullable(),
});
export type ConviteDaAula = z.infer<typeof conviteDaAula>;

/** `aula`: há uma aula ao vivo da turma. Serve só para o Codey perguntar mais vezes. */
export const aulaParaOCodey = z.strictObject({ versao: z.literal(1), tipo: z.literal("aula"), aula: z.boolean(), convite: conviteDaAula.nullable() });
export type AulaParaOCodey = z.infer<typeof aulaParaOCodey>;

export const doCodeyParaAula = z.discriminatedUnion("tipo", [
  z.strictObject({ versao: z.literal(1), tipo: z.literal("resposta-ao-convite"), convite: idConvite, resposta: z.enum(["comecou", "recusou"]) }),
  z.strictObject({ versao: z.literal(1), tipo: z.literal("pedir-ajuda"), convite: idConvite, passo: contador(MAXIMO_PASSOS) }),
  z.strictObject({ versao: z.literal(1), tipo: z.literal("cancelar-ajuda"), convite: idConvite }),
]);
export type DoCodeyParaAula = z.infer<typeof doCodeyParaAula>;
