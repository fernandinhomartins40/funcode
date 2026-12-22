import { z } from "zod";
import { contador, idExercicio, semRepetir, texto, versao } from "./comum.js";

/** Marca o espaço a preencher no exercício "complete". */
export const LACUNA = "____";

const comum = {
  id: idExercicio,
  versao,
  enunciado: texto(500),
  /** Aparece quando o aluno acerta. */
  explicacao: texto(800),
  /** Aparece quando o aluno erra, antes de tentar de novo. */
  dica: texto(500),
};
const codigo = texto(2000);
const opcoes = z.array(texto(300)).min(2).max(6).refine(semRepetir, "Opção repetida");

/** O aluno toca na linha errada. A contagem começa em 1, como no editor. */
export const cacaAoErro = z
  .strictObject({ ...comum, tipo: z.literal("caca-ao-erro"), codigo, linhaErrada: contador(100) })
  .refine((e) => Boolean(e.codigo.split("\n")[e.linhaErrada - 1]?.trim()), {
    path: ["linhaErrada"],
    message: "A linha errada não existe ou está vazia",
  });

/** Escolha entre opções. Sem código (null), serve para perguntas de conceito. */
export const prevejaOResultado = z
  .strictObject({
    ...comum,
    tipo: z.literal("preveja-o-resultado"),
    codigo: codigo.nullable(),
    opcoes,
    correta: texto(300),
  })
  .refine((e) => e.opcoes.includes(e.correta), { path: ["correta"], message: "A correta precisa estar nas opções" });

/** O código tem uma lacuna (____) e o aluno escolhe o que entra nela. */
export const complete = z
  .strictObject({ ...comum, tipo: z.literal("complete"), codigo, opcoes, correta: texto(300) })
  .refine((e) => e.opcoes.includes(e.correta), { path: ["correta"], message: "A correta precisa estar nas opções" })
  .refine((e) => (e.codigo.match(/_{4,}/g) ?? []).join(" ") === LACUNA, {
    path: ["codigo"],
    message: `O código precisa de uma lacuna ${LACUNA}, e só uma`,
  });

/** Os itens ficam no arquivo na ordem certa. Quem mostra embaralha. */
export const ordene = z.strictObject({
  ...comum,
  tipo: z.literal("ordene"),
  itens: z.array(texto(300)).min(3).max(8).refine(semRepetir, "Item repetido"),
});

export const exercicio = z.discriminatedUnion("tipo", [cacaAoErro, prevejaOResultado, complete, ordene]);

export type Exercicio = z.infer<typeof exercicio>;
