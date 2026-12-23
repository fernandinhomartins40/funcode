// Correção dos quatro tipos de exercício. Pura: não lê nem grava nada.
import type { Exercicio } from "./tipos.js";

/** Caça ao erro: a linha tocada (começa em 1). Escolha: a opção. Ordene: os itens na ordem montada. */
export type Resposta = number | string | string[];

export function corrigir(e: Exercicio, resposta: Resposta): boolean {
  if (e.tipo === "caca-ao-erro") return resposta === e.linhaErrada;
  if (e.tipo === "ordene") return Array.isArray(resposta) && resposta.length === e.itens.length && resposta.every((x, i) => x === e.itens[i]);
  return resposta === e.correta;
}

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

/** Sobe (-1) ou desce (+1) o item da posição i; nas pontas, nada muda. */
export function mover<T>(lista: T[], i: number, sentido: -1 | 1): T[] {
  const j = i + sentido;
  if (i < 0 || j < 0 || i >= lista.length || j >= lista.length) return lista;
  const nova = [...lista];
  [nova[i], nova[j]] = [nova[j], nova[i]];
  return nova;
}
