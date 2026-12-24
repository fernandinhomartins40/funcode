// O que as três telas recebem. Só tipos.
import type { SlidePublico } from "@funcode/db/roteiro";

export type VotacaoNaTela = {
  situacao: "esperando" | "aberta" | "encerrada";
  votos: number;
  meuVoto: number | null;
  totais?: number[];
  correta?: number;
  explicacao?: string;
};

type SemAula = { situacao: "aguardando" } | { situacao: "encerrada"; sessao?: string };

export type EstadoDoAluno =
  | SemAula
  | {
      situacao: "ao-vivo";
      sessao: string;
      /** Onde o professor está. */
      passo: number;
      /** Até onde a aula chegou: dá para rever até aqui. */
      maior: number;
      total: number;
      /** O slide que veio nesta resposta (o do professor, ou o que o aluno pediu para rever). */
      n: number;
      slide: SlidePublico;
      votacao: VotacaoNaTela | null;
    };

export type EstadoDoTelao = SemAula | { situacao: "ao-vivo"; sessao: string; passo: number; votacao: VotacaoNaTela | null };

export type EstadoDoProfessor =
  | SemAula
  | { situacao: "ao-vivo"; sessao: string; passo: number; acompanhando: number; votacoes: { passo: number; aberta: boolean; totais: number[] }[] };
