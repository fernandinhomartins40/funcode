// A correção dos quatro tipos de exercício, usada igual pelo portal e pelo Codey. Pura: não lê nem grava nada.
// Só tipos são importados: este arquivo não leva o zod junto.
import type { Exercicio } from "./exercicio.js";

/** Caça ao erro: o número da linha (começa em 1). Escolha: a opção. Ordene: os itens na ordem montada. */
export type RespostaDeExercicio = number | string | string[];

export function respostaCerta(e: Exercicio): RespostaDeExercicio {
  if (e.tipo === "caca-ao-erro") return e.linhaErrada;
  return e.tipo === "ordene" ? [...e.itens] : e.correta;
}

/** A resposta conferida, ou nulo quando o que chegou não tem a forma deste exercício. */
export function conferirResposta(e: Exercicio, r: unknown): { resposta: RespostaDeExercicio; correta: boolean } | null {
  if (e.tipo === "caca-ao-erro") {
    const linhas = e.codigo.split("\n").length;
    return typeof r === "number" && Number.isInteger(r) && r >= 1 && r <= linhas ? { resposta: r, correta: r === e.linhaErrada } : null;
  }
  if (e.tipo === "ordene") {
    const vale = Array.isArray(r) && r.length === e.itens.length && e.itens.every((item) => r.includes(item));
    return vale ? { resposta: r as string[], correta: e.itens.every((item, i) => (r as string[])[i] === item) } : null;
  }
  return typeof r === "string" && e.opcoes.includes(r) ? { resposta: r, correta: r === e.correta } : null;
}
