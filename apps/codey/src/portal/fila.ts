// A fila do que o Codey manda ao portal: passos de missão e exercícios resolvidos. A lista mora no disco: fechar o app
// ou ficar sem internet não perde nada. Cada item leva a conta que estava conectada quando foi feito e só vai para ela:
// o PC pode ser de várias pessoas. Só a confirmação do portal tira um item daqui.
import { gravarAtomico, lerJsonDeDados } from "../config.js";
import type { Pedir, Resposta } from "./http.js";

const MAXIMO = 5000;
/** `conta`: identificador opaco da conta (nunca e-mail nem nome). Sem ele, foi feito sem nenhuma conta. */
type Item<T> = { valor: T; conta?: string };
const CONTA = /^[A-Za-z0-9_:-]{16,80}$/;

/** O que fazer depois de uma rodada de envio. `adiada`: sobrou o que o portal ainda não pode receber. */
export type Rodada = "vazia" | "adiada" | "sem-resposta" | "chave-recusada" | "suspensa" | "aguardar";
/**
 * O que a resposta do portal diz sobre um item: saiu da fila, fica para depois (sem travar os outros), tenta de novo já
 * com o valor corrigido, ou não se entendeu a resposta (para tudo).
 */
export type Destino<T> = "tirar" | "adiar" | "insistir" | { corrigido: T } | undefined;

export interface Tipo<T> {
  rota: string;
  ler(x: unknown): T | undefined;
  mesmo(a: T, b: T): boolean;
  /** O novo toma o lugar do que ainda espera: só o último vale. */
  troca?(antigo: T, novo: T): boolean;
  decidir(r: Resposta, valor: T): Destino<T>;
}

export function criarFila<T extends object>(arquivo: string, tipo: Tipo<T>, registrar: (t: string) => void) {
  /** O disco guarda o item com a conta ao lado dos outros campos. A fila antiga, sem conta, continua sendo lida. */
  function lerItem(x: unknown): Item<T>[] {
    if (typeof x !== "object" || x === null) return [];
    const { conta, ...resto } = x as { conta?: unknown };
    const valor = tipo.ler(resto);
    if (!valor || (conta !== undefined && (typeof conta !== "string" || !CONTA.test(conta)))) return [];
    return [{ valor, ...(conta !== undefined && { conta }) }];
  }
  const salvo = lerJsonDeDados(arquivo);
  let fila: Item<T>[] = Array.isArray(salvo) ? salvo.flatMap(lerItem) : [];
  const rodando = new Map<string, Promise<Rodada>>();

  const gravar = (nova: Item<T>[]) => {
    gravarAtomico(arquivo, JSON.stringify(nova.map((x) => ({ ...x.valor, ...(x.conta && { conta: x.conta }) }))));
    fila = nova;
  };

  async function rodada(pedir: Pedir, chave: string, conta: string): Promise<Rodada> {
    const corrigidos = new Set<Item<T>>();
    let adiados = 0;
    let insistentes = 0;
    let i = 0;
    while (i < fila.length) {
      const item = fila[i];
      // O que é de outra conta fica esperando a dona dele voltar.
      if (item.conta !== conta) {
        i++;
        continue;
      }
      const r = await pedir("POST", tipo.rota, { chave, corpo: item.valor });
      if (r.status === 401) return "chave-recusada";
      if (r.status === 403) return "suspensa";
      if (r.status === 429) return "aguardar";
      const destino = tipo.decidir(r, item.valor);
      if (!destino) return "sem-resposta";
      if (destino === "tirar") gravar(fila.filter((x) => x !== item));
      else if (destino === "adiar") {
        adiados++;
        i++;
      } else if (destino === "insistir" || corrigidos.has(item)) {
        insistentes++;
        i++;
      } else {
        const novo = { ...item, valor: destino.corrigido };
        corrigidos.add(novo);
        gravar(fila.map((x) => (x === item ? novo : x)));
      }
    }
    const sobrou = fila.filter((x) => x.conta === conta).length;
    if (!sobrou) return "vazia";
    // Sobrou só o que ficou para depois: não precisa segurar o resto da ligação.
    return !insistentes && sobrou === adiados ? "adiada" : "aguardar";
  }

  return {
    /** Sem conta: tudo que espera. Com conta: só o que ainda pode ir para ela. */
    tamanho: (conta?: string) => fila.filter((x) => !conta || !x.conta || x.conta === conta).length,
    /** Repetir o mesmo item não aumenta a fila. Devolve false se ele não tem a forma certa ou a fila encheu. */
    adicionar(bruto: unknown, conta?: string): boolean {
      const valor = tipo.ler(bruto);
      if (!valor || fila.length >= MAXIMO) return false;
      if (fila.some((y) => y.conta === conta && tipo.mesmo(y.valor, valor))) return true;
      gravar([...fila.filter((y) => y.conta !== conta || !tipo.troca?.(y.valor, valor)), { valor, ...(conta && { conta }) }]);
      return true;
    },
    /** O que foi feito sem nenhuma conta vai para a primeira que conectar. `antes` é a marca provisória da mesma ligação. */
    adotar(conta: string, antes?: string): void {
      const minha = (x: Item<T>) => !x.conta || x.conta === antes;
      if (fila.some(minha)) gravar(fila.map((x) => (minha(x) ? { ...x, conta } : x)));
    },
    /** Uma rodada por vez para cada conta. */
    enviar(pedir: Pedir, chave: string, conta: string): Promise<Rodada> {
      let r = rodando.get(conta);
      if (!r) rodando.set(conta, (r = rodada(pedir, chave, conta).finally(() => rodando.delete(conta))));
      return r;
    },
  };
}
