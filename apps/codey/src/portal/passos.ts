// Passos de missão concluídos esperando o portal, na fila de `fila.ts`.
import { z } from "zod";
import { mensagemDoCodey, type MensagemDoCodey } from "../contratos/index.js";
import { criarFila, type Tipo } from "./fila.js";

export type { Rodada } from "./fila.js";
export type PassoFeito = Extract<MensagemDoCodey, { tipo: "passo-feito" }>;

export function lerPasso(x: unknown): PassoFeito | undefined {
  const r = mensagemDoCodey.safeParse(x);
  return r.success && r.data.tipo === "passo-feito" ? r.data : undefined;
}

const tipoPasso = (registrar: (t: string) => void): Tipo<PassoFeito> => ({
  rota: "/api/codey/progresso",
  ler: lerPasso,
  mesmo: (a, b) => a.projeto === b.projeto && a.missao.id === b.missao.id && a.missao.versao === b.missao.versao && a.missao.passo === b.missao.passo,
  decidir(r, passo) {
    if (r.status === 200) return ["gravado", "repetido"].includes(r.dados?.resultado) ? "tirar" : undefined;
    if (r.status === 400) {
      registrar("passo recusado pelo portal: formato");
      return "tirar";
    }
    if (r.status !== 422) return undefined;
    // O relógio do PC está adiantado. O passo já foi feito: vale a hora do portal.
    if (r.dados?.resultado === "data-no-futuro") {
      const agora = z.iso.datetime().safeParse(r.dados?.agora);
      return agora.success ? { corrigido: { ...passo, feitoEm: agora.data } } : "insistir";
    }
    // O portal ainda não publicou esta missão (ou a versão nova dela): o passo espera a publicação.
    if (r.dados?.resultado === "missao-desconhecida") return "adiar";
    if (!["passo-invalido", "projetos-demais"].includes(r.dados?.resultado)) return undefined;
    registrar(`passo recusado pelo portal: ${r.dados.resultado}`);
    return "tirar";
  },
});

export function criarFilaDePassos(arquivo: string, registrar: (t: string) => void = (t) => console.log(`[portal] ${t}`)) {
  const fila = criarFila(arquivo, tipoPasso(registrar), registrar);
  return {
    ...fila,
    adicionar: (x: Omit<PassoFeito, "versao" | "tipo">, conta?: string): boolean => fila.adicionar({ versao: 1, tipo: "passo-feito", ...x }, conta),
  };
}
