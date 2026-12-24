// O que a nuvem pode pedir: quatro coisas, conferidas de novo aqui. Não existe caminho para arquivo, terminal ou ajuste.
import type { MensagemDaNuvem } from "../contratos/index.js";
import type { ProjetoSessoes } from "../sessoes.js";
import { balde } from "./balde.js";
import { nomeParaNuvem } from "./para-nuvem.js";

export interface NoPc {
  /** O projeto aberto na tela do Codey agora. */
  aberto(): ProjetoSessoes | undefined;
  /** O pedido que a nuvem está vendo. */
  pedido(): { id: string; deLonge: boolean; /** O que foi mostrado ainda é o que vai acontecer? */ conferir(): boolean } | undefined;
  /** Plano que o coordenador ainda está escrevendo. */
  cancelarPlano(projetoId: string): void;
  convidar(missao: { id: string; versao: number }): void;
}
export type Desfecho = "feito" | "projeto-errado" | "pedido-errado" | "so-no-pc" | "mudou" | "excesso";

/** Mensagens remotas ainda sem resposta que uma IA guarda. */
const MAXIMO_NA_FILA = 5;

export function criarEntrada(pc: NoPc, agora?: () => number) {
  const cabeMensagem = balde(5, 1 / 3, agora);
  const cabeConvite = balde(2, 1 / 10, agora);

  return (m: MensagemDaNuvem): Desfecho => {
    if (m.tipo === "abrir-missao") {
      if (!cabeConvite()) return "excesso";
      pc.convidar(m.missao);
      return "feito";
    }
    const p = pc.aberto();
    if (m.tipo === "responder-pedido") {
      const visto = pc.pedido();
      // O id é sorteado no PC a cada pedido: resposta velha, repetida ou inventada não acha dono.
      if (!p || !visto || visto.id !== m.pedido) return "pedido-errado";
      if (m.resposta === "permitir" && !visto.deLonge) return "so-no-pc";
      if (m.resposta === "permitir" && !visto.conferir()) return "mudou";
      return p.responderPermissao(m.pedido, m.resposta === "permitir") ? "feito" : "pedido-errado";
    }
    if (!p || nomeParaNuvem(p.projeto.nome) !== m.projeto) return "projeto-errado";
    if (m.tipo === "parar") {
      pc.cancelarPlano(p.projeto.id);
      p.parar();
      return "feito";
    }
    // Direto à IA principal, com o modelo, a conta e a permissão que já estão lá. Não passa pelo coordenador:
    // um "ok" de longe não começa um plano.
    if (!p.principal || p.principal.filaAtual.length >= MAXIMO_NA_FILA || !cabeMensagem()) return "excesso";
    void p.principal.enviarDeLonge(m.texto);
    return "feito";
  };
}
