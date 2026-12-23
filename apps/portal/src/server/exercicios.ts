import { createHash } from "node:crypto";
import { prisma } from "@funcode/db";
import type { Exercicio } from "@funcode/db/conteudo";
import { licaoDo } from "./trilha";

// Exercícios no portal. O gabarito fica no servidor: ao navegador vai só o que se precisa para responder.
// Quem chama já passou pela guarda e informa a pessoa da sessão.

/** Caça ao erro: o número da linha. Escolha: a opção. Ordene: os itens na ordem montada. */
export type Resposta = number | string | string[];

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

/** A resposta no formato do exercício, ou nulo quando o que chegou não serve. */
function conferida(e: Exercicio, r: unknown): { resposta: Resposta; correta: boolean } | null {
  if (e.tipo === "caca-ao-erro") {
    const linhas = e.codigo.split("\n").length;
    return typeof r === "number" && Number.isInteger(r) && r >= 1 && r <= linhas ? { resposta: r, correta: r === e.linhaErrada } : null;
  }
  if (e.tipo === "ordene") {
    const vale = Array.isArray(r) && r.length === e.itens.length && e.itens.every((item) => r.includes(item));
    return vale ? { resposta: r as string[], correta: e.itens.every((item, i) => r[i] === item) } : null;
  }
  return typeof r === "string" && e.opcoes.includes(r) ? { resposta: r, correta: r === e.correta } : null;
}

export async function responder(userId: string, licaoId: string, exercicioId: string, resposta: unknown): Promise<Retorno> {
  const licao = await licaoDo(userId, licaoId);
  const exercicio = licao?.exercicios.find((x) => x.id === exercicioId);
  if (!licao || !exercicio) return { ok: false, mensagem: "Este exercício não está disponível." };
  const e = exercicio.conteudo as unknown as Exercicio;
  const r = conferida(e, resposta);
  if (!r) return { ok: false, mensagem: "Escolha uma resposta." };

  const courseId = licao.module.courseId;
  const matricula = await prisma.enrollment.upsert({ where: { userId_courseId: { userId, courseId } }, update: {}, create: { userId, courseId } });
  const progresso = await prisma.lessonProgress.upsert({
    where: { enrollmentId_lessonId: { enrollmentId: matricula.id, lessonId: licao.id } },
    update: {},
    create: { enrollmentId: matricula.id, lessonId: licao.id },
  });
  const antes = await prisma.exerciseResponse.count({ where: { exerciseId: e.id, progressId: progresso.id } });
  await prisma.exerciseResponse.create({
    data: { exerciseId: e.id, progressId: progresso.id, versao: exercicio.versao, resposta: JSON.stringify(r.resposta), correta: r.correta, tentativa: antes + 1 },
  });
  return r.correta ? { ok: true, acertou: true, explicacao: e.explicacao } : { ok: true, acertou: false, dica: e.dica };
}
