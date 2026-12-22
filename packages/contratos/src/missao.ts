import { z } from "zod";
import { chaveAjuste, idExercicio, idMissao, linha, MAXIMO_PASSOS, semRepetir, texto, versao } from "./comum.js";

export const modelo = z.enum(["pagina", "quiz", "app-tarefas", "jogo-nave", "mundo-3d", "api-postgres"]);

/**
 * Arquivo dentro do projeto, com "/" entre as pastas. Recusa caminho absoluto, "..", unidade do Windows e .env.
 * Quem abre o arquivo ainda precisa conferir atalhos (links) que saiam do projeto.
 */
export const arquivoDoProjeto = z
  .string()
  .max(200)
  .regex(/^[\p{L}\p{N}_.\-@()[\] ]+(\/[\p{L}\p{N}_.\-@()[\] ]+)*$/u, "Use um caminho dentro do projeto")
  .refine((caminho) => caminho.split("/").every((parte) => !/^ |[. ]$/.test(parte)), "Pasta ou arquivo inválido")
  .refine(
    (caminho) => caminho.split("/").every((parte) => !/^\.env/i.test(parte) || parte === ".env.example"),
    "Arquivo de segredos não pode ser prova",
  );

/** Como o Codey sabe que o passo foi feito. */
export const prova = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("abriu"), onde: z.enum(["projeto", "painel", "codigo", "historico"]) }),
  z.strictObject({ tipo: z.literal("valor-mudou"), chave: chaveAjuste }),
  /** O texto é procurado como está, sem expressão regular. */
  z.strictObject({ tipo: z.literal("arquivo-contem"), arquivo: arquivoDoProjeto, texto: texto(300) }),
  z.strictObject({ tipo: z.literal("portao-verde") }),
  z.strictObject({ tipo: z.literal("salvou-github") }),
  z.strictObject({ tipo: z.literal("publicou") }),
  /** Só quando não houver como medir. */
  z.strictObject({ tipo: z.literal("marcou") }),
]);

export const passo = z.strictObject({
  titulo: linha(80),
  fazer: texto(500),
  porque: texto(500),
  dica: texto(500),
  pedidoPronto: texto(2000).nullable(),
  prova,
});

export const missao = z.strictObject({
  id: idMissao,
  versao,
  titulo: linha(80),
  modelo,
  passos: z.array(passo).min(1).max(MAXIMO_PASSOS),
  exercicios: z.array(idExercicio).max(20).refine(semRepetir, "Exercício repetido"),
});

export type Modelo = z.infer<typeof modelo>;
export type Prova = z.infer<typeof prova>;
export type Passo = z.infer<typeof passo>;
export type Missao = z.infer<typeof missao>;
