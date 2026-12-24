// As missões e os exercícios que este Codey tem: só os que vieram dentro do instalador (conteudo.json, copiado de
// conteudo/semanas).
// O portal pode pedir uma pelo id e pela versão; o conteúdo dela nunca vem de fora.
import { exercicio as esquemaDeExercicio, missao as esquema, type Exercicio, type Missao } from "../contratos/index.js";
import conteudo from "./conteudo.json" with { type: "json" };
import { temModelo } from "./modelos.js";
import type { SemanaDeMissoes } from "./tipos.js";

export interface Catalogo {
  semanas: SemanaDeMissoes[];
  /** À parte das missões: têm o gabarito e não vão inteiros para a tela. */
  exercicios: { numero: number; titulo: string; exercicios: Exercicio[] }[];
  /** Com versão, só a versão exata. */
  achar(id: unknown, versao?: number): Missao | undefined;
  /** A que vem depois na trilha; sem id, a primeira. */
  depoisDe(id?: string): Missao | undefined;
}

export function carregarCatalogo(bruto: { numero: number; titulo: string; projeto: string; missoes: unknown[]; exercicios?: unknown[] }[] = conteudo.semanas, modelo: (m: Missao["modelo"]) => boolean = temModelo): Catalogo {
  const semanas = bruto.map((s) => ({
    numero: s.numero,
    titulo: s.titulo,
    projeto: s.projeto,
    // Missão estragada fica de fora: ela não derruba o Codey nem as outras.
    missoes: s.missoes.flatMap((m) => {
      const r = esquema.safeParse(m);
      if (!r.success) console.error(`[missões] semana ${s.numero}: missão fora do contrato, ignorada.`);
      return r.success ? [{ ...r.data, disponivel: modelo(r.data.modelo) }] : [];
    }),
  }));
  const exercicios = bruto.map((s) => ({
    numero: s.numero,
    titulo: s.titulo,
    exercicios: (s.exercicios ?? []).flatMap((e) => {
      const r = esquemaDeExercicio.safeParse(e);
      if (!r.success) console.error(`[exercícios] semana ${s.numero}: exercício fora do contrato, ignorado.`);
      return r.success ? [r.data] : [];
    }),
  }));
  const todas = semanas.flatMap((s) => s.missoes);
  return {
    semanas,
    exercicios,
    achar: (id, versao) => todas.find((m) => m.id === id && (versao === undefined || m.versao === versao)),
    depoisDe: (id) => todas[id === undefined ? 0 : todas.findIndex((m) => m.id === id) + 1],
  };
}
