// O anel da esfera: um arco por passo da missão, e o ciclo de um pedido (Pedir, Planejar, Criar, Testar, Salvar).
import type { Missao } from "./tipos.js";

export interface Anel {
  total: number;
  /** Índice do passo em que o aluno está; -1 quando nenhum. */
  atual: number;
  /** Índices dos passos fechados. Só a E1 (provas) enche isto na missão; nos exercícios são os acertos. */
  feitos: number[];
}

export type EstadoArco = "feito" | "atual" | "falta";
export interface Arco {
  inicio: number; // radianos, a partir do alto, no sentido horário
  fim: number;
  estado: EstadoArco;
}

export function arcosDoAnel({ total, atual, feitos }: Anel): Arco[] {
  if (total < 1) return [];
  const parte = (Math.PI * 2) / total;
  const folga = total === 1 ? 0 : Math.min(0.12, parte * 0.2);
  return Array.from({ length: total }, (_, i) => ({
    inicio: -Math.PI / 2 + i * parte + folga / 2,
    fim: -Math.PI / 2 + (i + 1) * parte - folga / 2,
    estado: feitos.includes(i) ? "feito" : i === atual ? "atual" : "falta",
  }));
}

export const passoValido = (missao: Missao, passo: number) => Math.max(0, Math.min(missao.passos.length - 1, Math.trunc(passo) || 0));

/** Sem guia não há anel: o aluno trabalha livre, na mesma tela. */
export const anelDoGuia = (guia: boolean, missao: Missao, passo: number, feitos: number[] = []): Anel | undefined =>
  guia ? { total: missao.passos.length, atual: passoValido(missao, passo), feitos } : undefined;

/** A escolha guardada do guia. Na primeira vez, ligado. */
export const lerGuia = (guardado: string | null) => guardado !== "sem";

export const CICLO = ["Pedir", "Planejar", "Criar", "Testar", "Salvar"] as const;

const SALVA = /\bgit\b[^\n;&|]*\b(commit|push)\b/i;
const TESTA = /\b(test|tests|check|lint|build|typecheck|vitest|jest|playwright|pytest)\b|--test\b/i;

/**
 * Em que etapa do ciclo o trabalho está, pelo que dá para ver: plano sendo montado ou esperando o ok, IA trabalhando,
 * comando de teste ou de salvar em andamento. Parado, é hora de pedir.
 */
export function faseDoCiclo(x: { planejando: boolean; trabalhando: boolean; comando?: string }): number {
  if (x.planejando) return 1;
  if (!x.trabalhando) return 0;
  if (x.comando && SALVA.test(x.comando)) return 4;
  if (x.comando && TESTA.test(x.comando)) return 3;
  return 2;
}
