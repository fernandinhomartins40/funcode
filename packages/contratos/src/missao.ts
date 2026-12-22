import { z } from "zod";
import { chaveAjuste, idExercicio, idMissao, linha, MAXIMO_PASSOS, semRepetir, texto, versao } from "./comum.js";

export const modelo = z.enum(["pagina", "quiz", "app-tarefas", "jogo-nave", "mundo-3d", "api-postgres"]);

const EXEMPLOS_DE_ENV = /^\.env\.(example|exemplo)$/;
/** Pastas e arquivos que costumam guardar senha ou chave. O .git/config pode ter a senha no endereço do repositório. */
const SEGREDOS =
  /^(\.env.*|.*\.env|\.dev\.vars.*|\.git|\.ssh|\.aws|\.npmrc|[._]netrc|\.pgpass|\.git-credentials|id_(rsa|dsa|ecdsa|ed25519)|.*\.(pem|key|pfx|p12|ppk))$/i;
/** No Windows estes nomes abrem um dispositivo, com qualquer extensão: ler "CON" trava à espera do teclado. */
const DISPOSITIVOS = /^(con|prn|aux|nul|(com|lpt)[0-9¹²³]) *(\.|$)/i;

/**
 * Arquivo dentro do projeto, com "/" entre as pastas. Recusa caminho absoluto, "..", unidade e dispositivo do Windows
 * e arquivos conhecidos de segredo.
 * Quem abre o arquivo ainda precisa conferir atalhos (links) que saiam do projeto.
 */
export const arquivoDoProjeto = z
  .string()
  .max(200)
  .regex(/^[\p{L}\p{N}_.\-@()[\] ]+(\/[\p{L}\p{N}_.\-@()[\] ]+)*$/u, "Use um caminho dentro do projeto")
  .refine((caminho) => caminho.split("/").every((parte) => !/^ |[. ]$/.test(parte)), "Pasta ou arquivo inválido")
  .refine(
    (caminho) => caminho.split("/").every((parte) => !SEGREDOS.test(parte) || EXEMPLOS_DE_ENV.test(parte)),
    "Arquivo de segredos não pode ser prova",
  )
  .refine((caminho) => caminho.split("/").every((parte) => !DISPOSITIVOS.test(parte)), "Nome reservado do Windows");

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
