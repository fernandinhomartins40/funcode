// As missões que este Codey tem: só as que vieram dentro do instalador (conteudo.json, copiado de conteudo/semanas).
// O portal pode pedir uma pelo id e pela versão; o conteúdo dela nunca vem de fora.
import { missao as esquema, type Missao } from "../contratos/index.js";
import conteudo from "./conteudo.json" with { type: "json" };
import { temModelo } from "./modelos.js";
import type { SemanaDeMissoes } from "./tipos.js";

export interface Catalogo {
  semanas: SemanaDeMissoes[];
  /** Com versão, só a versão exata. */
  achar(id: unknown, versao?: number): Missao | undefined;
  /** A que vem depois na trilha; sem id, a primeira. */
  depoisDe(id?: string): Missao | undefined;
}

export function carregarCatalogo(bruto: { numero: number; titulo: string; projeto: string; missoes: unknown[] }[] = conteudo.semanas, modelo: (m: Missao["modelo"]) => boolean = temModelo): Catalogo {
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
  const todas = semanas.flatMap((s) => s.missoes);
  return {
    semanas,
    achar: (id, versao) => todas.find((m) => m.id === id && (versao === undefined || m.versao === versao)),
    depoisDe: (id) => todas[id === undefined ? 0 : todas.findIndex((m) => m.id === id) + 1],
  };
}
