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
      missao: MissaoDoAluno | null;
    };

export type EstadoDoTelao = SemAula | { situacao: "ao-vivo"; sessao: string; passo: number; votacao: VotacaoNaTela | null };

export type EstadoDoProfessor =
  | SemAula
  | { situacao: "ao-vivo"; sessao: string; passo: number; acompanhando: number; votacoes: { passo: number; aberta: boolean; totais: number[] }[]; missao: PainelDaMissao | null };

/** A linha de um aluno no painel da missão. Só isto sai dele: nada do projeto, do computador ou da conversa. */
export type AlunoNaMissao = {
  nome: string;
  /** `sem-codey`: o convite ainda não chegou a nenhum computador dele. */
  situacao: "sem-codey" | "convite" | "recusou" | "fazendo" | "terminou";
  passo: number | null;
  /** Minutos sem fechar um passo, quando passa do limite. */
  parado: number | null;
  ajuda: { id: string; passo: number; ha: number } | null;
};
export type PainelDaMissao = { id: string; missao: string; titulo: string; total: number; aberta: boolean; alunos: AlunoNaMissao[] };

export type MissaoDoAluno = {
  id: string;
  titulo: string;
  total: number;
  passo: number;
  terminou: boolean;
  /** O convite apareceu em um Codey da pessoa. */
  chegou: boolean;
  resposta: "comecou" | "recusou" | null;
  ajuda: { passo: number; situacao: "aberta" | "atendida" } | null;
};
