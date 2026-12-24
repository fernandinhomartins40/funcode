// Passos concluídos esperando o portal. A lista mora no disco: fechar o app ou ficar sem internet não perde nada.
import { z } from "zod";
import { gravarAtomico, lerJsonDeDados } from "../config.js";
import { mensagemDoCodey, type MensagemDoCodey } from "../contratos/index.js";
import type { Pedir } from "./http.js";

export type PassoFeito = Extract<MensagemDoCodey, { tipo: "passo-feito" }>;
const MAXIMO = 5000;

export function lerPasso(x: unknown): PassoFeito | undefined {
  const r = mensagemDoCodey.safeParse(x);
  return r.success && r.data.tipo === "passo-feito" ? r.data : undefined;
}
const mesmo = (a: PassoFeito, b: PassoFeito) => a.projeto === b.projeto && a.missao.id === b.missao.id && a.missao.versao === b.missao.versao && a.missao.passo === b.missao.passo;

/** O que fazer depois de uma rodada de envio. */
export type Rodada = "vazia" | "sem-resposta" | "chave-recusada" | "suspensa" | "aguardar";

export function criarFilaDePassos(arquivo: string, registrar: (t: string) => void = (t) => console.log(`[portal] ${t}`)) {
  const salvo = lerJsonDeDados(arquivo);
  let fila: PassoFeito[] = Array.isArray(salvo) ? salvo.flatMap((x) => lerPasso(x) ?? []) : [];
  let rodando: Promise<Rodada> | undefined;

  const gravar = (nova: PassoFeito[]) => {
    gravarAtomico(arquivo, JSON.stringify(nova));
    fila = nova;
  };

  async function rodada(pedir: Pedir, chave: string): Promise<Rodada> {
    const corrigidos = new Set<PassoFeito>();
    let i = 0;
    while (i < fila.length) {
      const p = fila[i];
      const r = await pedir("POST", "/api/codey/progresso", { chave, corpo: p });
      const onde = fila.indexOf(p);
      const tirar = () => gravar(fila.filter((x) => x !== p));
      if (r.status === 200 && ["gravado", "repetido"].includes(r.dados?.resultado)) tirar();
      else if (r.status === 422 && r.dados?.resultado === "data-no-futuro") {
        // O relógio do PC está adiantado. O passo já foi feito: vale a hora do portal.
        const agora = z.iso.datetime().safeParse(r.dados?.agora);
        const novo = agora.success && !corrigidos.has(p) ? { ...p, feitoEm: agora.data } : undefined;
        if (novo) {
          corrigidos.add(novo);
          gravar(fila.map((x, n) => (n === onde ? novo : x)));
        } else i++; // fica na fila para a próxima rodada
      } else if (r.status === 422 && ["missao-desconhecida", "passo-invalido", "projetos-demais"].includes(r.dados?.resultado)) {
        registrar(`passo recusado pelo portal: ${r.dados.resultado}`);
        tirar();
      } else if (r.status === 400) {
        registrar("passo recusado pelo portal: formato");
        tirar();
      } else if (r.status === 401) return "chave-recusada";
      else if (r.status === 403) return "suspensa";
      else if (r.status === 429) return "aguardar";
      else return "sem-resposta";
    }
    return fila.length ? "aguardar" : "vazia";
  }

  return {
    tamanho: () => fila.length,
    /** Repetir o mesmo passo não aumenta a fila. Devolve false se o passo não tem a forma certa ou a fila encheu. */
    adicionar(x: Omit<PassoFeito, "versao" | "tipo">): boolean {
      const p = lerPasso({ versao: 1, tipo: "passo-feito", ...x });
      if (!p || fila.length >= MAXIMO) return false;
      if (!fila.some((y) => mesmo(y, p))) gravar([...fila, p]);
      return true;
    },
    /** Uma rodada por vez. Só a confirmação do portal tira um passo daqui. */
    enviar(pedir: Pedir, chave: string): Promise<Rodada> {
      return (rodando ??= rodada(pedir, chave).finally(() => (rodando = undefined)));
    },
  };
}
