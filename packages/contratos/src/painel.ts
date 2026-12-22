import { z } from "zod";
import { chaveAjuste, contador, linha, semRepetir, texto, versao } from "./comum.js";

const comum = {
  /** Constante exportada em ajustes.js. O valor atual mora lá, não aqui. */
  chave: chaveAjuste,
  rotulo: linha(40),
  /** O que essa linha do código faz, para o aluno. */
  explicacao: texto(300),
};
const numero = z.number().min(-1_000_000).max(1_000_000);

export const controle = z.discriminatedUnion("tipo", [
  z
    .strictObject({ ...comum, tipo: z.literal("numero"), minimo: numero, maximo: numero, passo: numero.positive() })
    .refine((c) => c.minimo < c.maximo && c.passo <= c.maximo - c.minimo, {
      path: ["maximo"],
      message: "O máximo precisa ser maior que o mínimo e caber ao menos um passo",
    }),
  z.strictObject({ ...comum, tipo: z.literal("cor") }),
  z.strictObject({ ...comum, tipo: z.literal("texto"), tamanhoMaximo: contador(500) }),
  z.strictObject({ ...comum, tipo: z.literal("liga-desliga") }),
  z.strictObject({
    ...comum,
    tipo: z.literal("escolha"),
    opcoes: z.array(linha(40)).min(2).max(12).refine(semRepetir, "Opção repetida"),
  }),
]);

/** painel.json de cada modelo. */
export const painel = z.strictObject({
  versao,
  controles: z
    .array(controle)
    .min(1)
    .max(20)
    .refine((lista) => semRepetir(lista.map((c) => c.chave)), "Chave repetida"),
});

export type Controle = z.infer<typeof controle>;
export type Painel = z.infer<typeof painel>;
