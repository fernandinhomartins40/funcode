// Um exercício resolvido no Codey, mandado ao portal por HTTP (POST /api/codey/exercicios). Não passa pela ponte:
// a lista fechada dela continua igual. O portal corrige de novo; o Codey não manda se acertou.
import { z } from "zod";
import { contador, idExercicio, texto, versao } from "./comum.js";

export const exercicioFeito = z.strictObject({
  versao: z.literal(1),
  tipo: z.literal("exercicio-feito"),
  exercicio: z.strictObject({ id: idExercicio, versao }),
  resposta: z.union([contador(100), texto(300), z.array(texto(300)).min(3).max(8)]),
});

/** O que o portal já tem resolvido. */
export const exerciciosResolvidos = z.array(z.strictObject({ id: idExercicio, versao })).max(2000);

export type ExercicioFeito = z.infer<typeof exercicioFeito>;
