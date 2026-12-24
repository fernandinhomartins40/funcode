// Passos concluídos esperando o portal. A lista mora no disco: fechar o app ou ficar sem internet não perde nada.
// Cada passo leva a conta que estava conectada quando foi feito e só vai para ela: o PC pode ser de várias pessoas.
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
/** `conta`: identificador opaco da conta (nunca e-mail nem nome). Sem ele, o passo foi feito sem nenhuma conta. */
type Item = { passo: PassoFeito; conta?: string };
const CONTA = /^[A-Za-z0-9_:-]{16,80}$/;
/** O disco guarda o passo com a conta ao lado dos outros campos. A fila antiga, sem conta, continua sendo lida. */
function lerItem(x: unknown): Item[] {
  if (typeof x !== "object" || x === null) return [];
  const { conta, ...resto } = x as { conta?: unknown };
  const passo = lerPasso(resto);
  if (!passo || (conta !== undefined && (typeof conta !== "string" || !CONTA.test(conta)))) return [];
  return [{ passo, ...(conta !== undefined && { conta }) }];
}
const mesmo = (a: PassoFeito, b: PassoFeito) => a.projeto === b.projeto && a.missao.id === b.missao.id && a.missao.versao === b.missao.versao && a.missao.passo === b.missao.passo;

/** O que fazer depois de uma rodada de envio. */
export type Rodada = "vazia" | "sem-resposta" | "chave-recusada" | "suspensa" | "aguardar";

export function criarFilaDePassos(arquivo: string, registrar: (t: string) => void = (t) => console.log(`[portal] ${t}`)) {
  const salvo = lerJsonDeDados(arquivo);
  let fila: Item[] = Array.isArray(salvo) ? salvo.flatMap(lerItem) : [];
  const rodando = new Map<string, Promise<Rodada>>();

  const gravar = (nova: Item[]) => {
    gravarAtomico(arquivo, JSON.stringify(nova.map((x) => ({ ...x.passo, ...(x.conta && { conta: x.conta }) }))));
    fila = nova;
  };

  async function rodada(pedir: Pedir, chave: string, conta: string): Promise<Rodada> {
    const corrigidos = new Set<Item>();
    let i = 0;
    while (i < fila.length) {
      const p = fila[i];
      // O passo de outra conta fica esperando a dona dele voltar.
      if (p.conta !== conta) {
        i++;
        continue;
      }
      const r = await pedir("POST", "/api/codey/progresso", { chave, corpo: p.passo });
      const tirar = () => gravar(fila.filter((x) => x !== p));
      if (r.status === 200 && ["gravado", "repetido"].includes(r.dados?.resultado)) tirar();
      else if (r.status === 422 && r.dados?.resultado === "data-no-futuro") {
        // O relógio do PC está adiantado. O passo já foi feito: vale a hora do portal.
        const agora = z.iso.datetime().safeParse(r.dados?.agora);
        const novo = agora.success && !corrigidos.has(p) ? { ...p, passo: { ...p.passo, feitoEm: agora.data } } : undefined;
        if (novo) {
          corrigidos.add(novo);
          gravar(fila.map((x) => (x === p ? novo : x)));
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
    return fila.some((x) => x.conta === conta) ? "aguardar" : "vazia";
  }

  return {
    /** Sem conta: tudo que espera. Com conta: só o que ainda pode ir para ela. */
    tamanho: (conta?: string) => fila.filter((x) => !conta || !x.conta || x.conta === conta).length,
    /** Repetir o mesmo passo não aumenta a fila. Devolve false se o passo não tem a forma certa ou a fila encheu. */
    adicionar(x: Omit<PassoFeito, "versao" | "tipo">, conta?: string): boolean {
      const passo = lerPasso({ versao: 1, tipo: "passo-feito", ...x });
      if (!passo || fila.length >= MAXIMO) return false;
      if (!fila.some((y) => y.conta === conta && mesmo(y.passo, passo))) gravar([...fila, { passo, ...(conta && { conta }) }]);
      return true;
    },
    /** Passo feito sem nenhuma conta vai para a primeira que conectar. `antes` é a marca provisória da mesma ligação. */
    adotar(conta: string, antes?: string): void {
      const minha = (x: Item) => !x.conta || x.conta === antes;
      if (fila.some(minha)) gravar(fila.map((x) => (minha(x) ? { ...x, conta } : x)));
    },
    /** Uma rodada por vez para cada conta. Só a confirmação do portal tira um passo daqui. */
    enviar(pedir: Pedir, chave: string, conta: string): Promise<Rodada> {
      let r = rodando.get(conta);
      if (!r) rodando.set(conta, (r = rodada(pedir, chave, conta).finally(() => rodando.delete(conta))));
      return r;
    },
  };
}
