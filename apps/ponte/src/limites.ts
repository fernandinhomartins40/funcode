// Todos os limites da ponte, num lugar só. Os testes trocam alguns; em produção valem estes.
import { MAXIMO_BYTES_MENSAGEM } from "@funcode/contratos";

export const LIMITES = {
  /** Um quadro maior que isto encerra a conexão antes de entrar na memória. */
  bytesMensagem: MAXIMO_BYTES_MENSAGEM,
  /** O que pode ficar parado na fila de quem lê devagar. Passou disso, a conexão cai. */
  bytesFila: 128 * 1024,
  /** Mensagens seguidas aceitas de uma vez, e quantas voltam a caber por segundo. */
  codey: { rajada: 60, porSegundo: 10 },
  tela: { rajada: 10, porSegundo: 1 },
  /** Mensagens recusadas (inválidas ou em excesso) antes de encerrar. */
  faltas: 20,
  /** Mensagens de uma conexão esperando a vez. */
  pendentes: 80,
  telasPorAluno: 5,
  /** Uma escola inteira sai pelo mesmo endereço: 30 alunos com computador e celular cabem com folga. */
  conexoesPorEndereco: 200,
  tentativasPorEndereco: { rajada: 300, porSegundo: 5 },
  /** O mesmo aparelho entrando e saindo sem parar. */
  entradasPorAparelho: { rajada: 10, porSegundo: 0.1 },
  conexoes: 1000,
  /** Um ping por intervalo. Quem não respondeu até o seguinte cai. */
  pingMs: 25_000,
  /** Grava o contato dos aparelhos e confere no banco quem ainda pode estar conectado. */
  conferirMs: 30_000,
  /** Sem conseguir conferir por este tempo, ninguém continua conectado. */
  semConferirMs: 120_000,
  /** Tela sem nenhum comando. Ela pode voltar com um bilhete novo. */
  telaOciosaMs: 2 * 60 * 60_000,
  /** Quanto a última situação de um aparelho desligado ainda aparece. */
  situacaoDesligadoMs: 10 * 60_000,
  /** Pedido sem nenhuma tela aberta: espera isto antes de avisar no celular. Dá tempo de responder no PC ou de a tela voltar. */
  esperaAvisoMs: 10_000,
};
export type Limites = typeof LIMITES;

type Medida = { rajada: number; porSegundo: number };

/** Balde de fichas: devolve false quando acabou. */
export function balde({ rajada, porSegundo }: Medida, agora = Date.now) {
  let fichas = rajada;
  let ultima = agora();
  return {
    tirar(): boolean {
      const t = agora();
      fichas = Math.min(rajada, fichas + ((t - ultima) / 1000) * porSegundo);
      ultima = t;
      if (fichas < 1) return false;
      fichas -= 1;
      return true;
    },
    cheio: () => fichas + ((agora() - ultima) / 1000) * porSegundo >= rajada,
  };
}
