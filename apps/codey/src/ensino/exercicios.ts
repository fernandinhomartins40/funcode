// O que a tela recebe de um exercício e a correção do que ela manda. A regra é a de packages/contratos, a mesma do portal.
// Puro: não lê nem grava nada. O gabarito fica aqui, no servidor local: à tela ele só vai depois do acerto.
import { conferirResposta, respostaCerta, type Exercicio, type RespostaDeExercicio } from "../contratos/index.js";
import type { ExercicioPublico, Retorno } from "./tipos.js";

/** Embaralha sempre igual para o mesmo exercício (nada pula de lugar ao redesenhar) e nunca devolve a ordem certa. */
export function embaralhar(itens: string[], semente: string): string[] {
  let s = [...semente].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
  const sortear = (n: number) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return Math.floor((s / 2 ** 32) * n);
  };
  const lista = [...itens];
  for (let i = lista.length - 1; i > 0; i--) {
    const j = sortear(i + 1);
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
  if (lista.every((x, i) => x === itens[i])) lista.push(lista.shift()!);
  return lista;
}

export function publico(e: Exercicio, resolvido: boolean): ExercicioPublico {
  return {
    id: e.id,
    versao: e.versao,
    tipo: e.tipo,
    enunciado: e.enunciado,
    codigo: "codigo" in e ? e.codigo : null,
    opcoes: e.tipo === "ordene" ? embaralhar(e.itens, e.id) : "opcoes" in e ? embaralhar(e.opcoes, e.id) : [],
    // Só o acerto é guardado, então quem resolveu respondeu isto.
    resolvido: resolvido ? { resposta: respostaCerta(e), explicacao: e.explicacao } : null,
  };
}

/** Nulo: o que chegou não tem a forma de uma resposta deste exercício. */
export function responder(e: Exercicio, resposta: unknown): (Retorno & { resposta: RespostaDeExercicio }) | null {
  const r = conferirResposta(e, resposta);
  if (!r) return null;
  return r.correta ? { acertou: true, explicacao: e.explicacao, resposta: r.resposta } : { acertou: false, dica: e.dica, resposta: r.resposta };
}
