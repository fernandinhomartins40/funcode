import { createHash } from "node:crypto";
import { conferirResposta, type ExercicioFeito, type RespostaDeExercicio } from "@funcode/contratos";
import { prisma } from "@funcode/db";
import type { Exercicio } from "@funcode/db/conteudo";
import { licaoDo } from "./trilha";

// Exercícios no portal. O gabarito fica no servidor: ao navegador vai só o que se precisa para responder.
// Quem chama já passou pela guarda e informa a pessoa da sessão.

export type Resposta = RespostaDeExercicio;

export type ExercicioPublico = {
  id: string;
  tipo: Exercicio["tipo"];
  enunciado: string;
  codigo: string | null;
  /** Opções (ou itens para ordenar), embaralhados. */
  opcoes: string[];
  /** Só vem preenchido depois que a pessoa acertou. */
  resolvido: { resposta: Resposta; explicacao: string } | null;
};

export type Retorno = { ok: true; acertou: true; explicacao: string } | { ok: true; acertou: false; dica: string } | { ok: false; mensagem: string };

/** Sempre a mesma ordem para o mesmo exercício, sem dar pista da ordem do arquivo, e nunca a ordem certa. */
function embaralhar(itens: string[], semente: string): string[] {
  const peso = (item: string) => createHash("sha256").update(`${process.env.AUTH_SECRET}|${semente}|${item}`).digest("hex");
  const lista = [...itens].sort((a, b) => peso(a).localeCompare(peso(b)));
  if (lista.every((x, i) => x === itens[i])) lista.push(lista.shift()!);
  return lista;
}

export function publico(e: Exercicio, resposta: string | undefined): ExercicioPublico {
  return {
    id: e.id,
    tipo: e.tipo,
    enunciado: e.enunciado,
    codigo: "codigo" in e ? e.codigo : null,
    opcoes: e.tipo === "ordene" ? embaralhar(e.itens, e.id) : "opcoes" in e ? embaralhar(e.opcoes, e.id) : [],
    resolvido: resposta === undefined ? null : { resposta: JSON.parse(resposta) as Resposta, explicacao: e.explicacao },
  };
}

type Licao = NonNullable<Awaited<ReturnType<typeof licaoDo>>>;

/**
 * Grava a tentativa. A trava na pessoa faz o site e o Codey, respondendo ao mesmo tempo, entrarem um de cada vez:
 * o acerto de uma versão fica guardado uma vez só.
 */
async function gravar(userId: string, licao: Licao, exercicio: Licao["exercicios"][number], r: { resposta: Resposta; correta: boolean }): Promise<"gravado" | "repetido"> {
  const courseId = licao.module.courseId;
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
    const matricula = await tx.enrollment.upsert({ where: { userId_courseId: { userId, courseId } }, update: {}, create: { userId, courseId } });
    const progresso = await tx.lessonProgress.upsert({
      where: { enrollmentId_lessonId: { enrollmentId: matricula.id, lessonId: licao.id } },
      update: {},
      create: { enrollmentId: matricula.id, lessonId: licao.id },
    });
    const onde = { exerciseId: exercicio.id, progressId: progresso.id };
    if (r.correta && (await tx.exerciseResponse.count({ where: { ...onde, versao: exercicio.versao, correta: true } }))) return "repetido";
    const antes = await tx.exerciseResponse.count({ where: onde });
    await tx.exerciseResponse.create({ data: { ...onde, versao: exercicio.versao, resposta: JSON.stringify(r.resposta), correta: r.correta, tentativa: antes + 1 } });
    return "gravado";
  });
}

export async function responder(userId: string, licaoId: string, exercicioId: string, resposta: unknown): Promise<Retorno> {
  const licao = await licaoDo(userId, licaoId);
  const exercicio = licao?.exercicios.find((x) => x.id === exercicioId);
  if (!licao || !exercicio) return { ok: false, mensagem: "Este exercício não está disponível." };
  const e = exercicio.conteudo as unknown as Exercicio;
  const r = conferirResposta(e, resposta);
  if (!r) return { ok: false, mensagem: "Escolha uma resposta." };
  await gravar(userId, licao, exercicio, r);
  return r.correta ? { ok: true, acertou: true, explicacao: e.explicacao } : { ok: true, acertou: false, dica: e.dica };
}

// ---------- Codey ----------

/** Os três primeiros saem da fila do Codey com confirmação; os três últimos fazem ele guardar e tentar depois. */
export type ResultadoDoCodey = "gravado" | "repetido" | "resposta-errada" | "versao-antiga" | "desconhecido" | "versao-nova" | "sem-acesso";

/** A resposta que veio do Codey é corrigida aqui, com o gabarito do banco. Só o acerto é guardado. */
export async function responderDoCodey(userId: string, m: ExercicioFeito): Promise<ResultadoDoCodey> {
  const linha = await prisma.exercise.findUnique({ where: { id: m.exercicio.id }, select: { lessonId: true, arquivado: true, versao: true } });
  if (!linha?.lessonId || linha.arquivado) return "desconhecido";
  if (m.exercicio.versao > linha.versao) return "versao-nova";
  if (m.exercicio.versao < linha.versao) return "versao-antiga";
  const licao = await licaoDo(userId, linha.lessonId);
  const exercicio = licao?.exercicios.find((x) => x.id === m.exercicio.id);
  if (!licao || !exercicio) return "sem-acesso";
  const r = conferirResposta(exercicio.conteudo as unknown as Exercicio, m.resposta);
  if (!r?.correta) return "resposta-errada";
  return gravar(userId, licao, exercicio, r);
}

/** O que a pessoa já resolveu, na versão que vale hoje. Só identificador e versão: nem resposta, nem texto. */
export async function resolvidosDe(userId: string): Promise<{ id: string; versao: number }[]> {
  const linhas = await prisma.exerciseResponse.findMany({
    where: { correta: true, progress: { enrollment: { userId } }, exercise: { arquivado: false } },
    select: { exerciseId: true, versao: true, exercise: { select: { versao: true } } },
    distinct: ["exerciseId", "versao"],
  });
  return linhas.filter((l) => l.versao === l.exercise.versao).map((l) => ({ id: l.exerciseId, versao: l.versao }));
}
