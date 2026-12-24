// Formato de missão, painel e exercício: o mesmo de packages/contratos (missao.ts, painel.ts, exercicio.ts), só os tipos.
// A tela usa estes tipos para não levar os contratos (e o zod) junto; o servidor valida com src/contratos. exemplo.test.ts
// valida o exemplo contra os contratos: se o formato mudar lá, o teste falha e estes tipos são atualizados.
// No fim, o que o motor de missões conta para a tela.

export type Modelo = "pagina" | "quiz" | "app-tarefas" | "jogo-nave" | "mundo-3d" | "api-postgres";

export type Prova =
  | { tipo: "abriu"; onde: "projeto" | "painel" | "codigo" | "historico" }
  | { tipo: "valor-mudou"; chave: string }
  | { tipo: "arquivo-contem"; arquivo: string; texto: string }
  | { tipo: "portao-verde" | "salvou-github" | "publicou" | "marcou" };

export interface Passo {
  titulo: string;
  fazer: string;
  porque: string;
  dica: string;
  pedidoPronto: string | null;
  prova: Prova;
}

export interface Missao {
  id: string;
  versao: number;
  titulo: string;
  modelo: Modelo;
  passos: Passo[];
  exercicios: string[];
}

/** Uma semana do curso com as missões que este Codey tem. Lista vazia: ainda não chegaram. `disponivel`: o modelo dela já existe. */
export interface SemanaDeMissoes {
  numero: number;
  titulo: string;
  projeto: string;
  missoes: (Missao & { disponivel: boolean })[];
}

/** Uma missão num projeto. Índices a partir de 0. */
export interface Andamento {
  projetoId: string;
  missao: string;
  /** É a missão que o projeto mostra agora. */
  aberta: boolean;
  feitos: number[];
  /** O primeiro passo que falta; -1 com tudo feito. */
  atual: number;
  terminou: boolean;
  mexeu: string;
}
export interface EstadoMissoes {
  guia: boolean;
  andamentos: Andamento[];
}

export type Controle = { chave: string; rotulo: string; explicacao: string } & (
  | { tipo: "numero"; minimo: number; maximo: number; passo: number }
  | { tipo: "cor" | "liga-desliga" }
  | { tipo: "texto"; tamanhoMaximo: number }
  | { tipo: "escolha"; opcoes: string[] }
);

export interface Painel {
  versao: number;
  controles: Controle[];
}

type Comum = { id: string; versao: number; enunciado: string; explicacao: string; dica: string };
export type Exercicio = Comum &
  (
    | { tipo: "caca-ao-erro"; codigo: string; linhaErrada: number }
    | { tipo: "preveja-o-resultado"; codigo: string | null; opcoes: string[]; correta: string }
    | { tipo: "complete"; codigo: string; opcoes: string[]; correta: string }
    | { tipo: "ordene"; itens: string[] }
  );

// ---------- Oficina: o projeto de verdade ----------

export interface EstadoPainel {
  /** painel.json: ok, não existe ou está fora do formato. */
  painel: "ok" | "sem" | "invalido";
  ajustes: "ok" | "sem" | "erro";
  aviso?: string;
  linhaDoErro?: number;
  controles: (Controle & {
    valor?: string | number | boolean;
    /** Linha do ajustes.js e o que está escrito nela. */
    linha?: number;
    codigo?: string;
    problema?: string;
    /** Sem controle: o valor não dá para mudar por aqui. */
    travado?: boolean;
  })[];
  /** Valor que o Painel gravou e que outro (a IA, um editor) voltou ao que era. */
  desfeitos: { chave: string; rotulo: string; valor: string | number | boolean }[];
}

export interface EstadoOficina {
  /** Endereço da prévia; sem ele, `motivo` diz por quê. */
  previa?: string;
  motivo?: string;
  temPagina: boolean;
  /** Muda quando um arquivo do projeto muda. */
  versao: string;
  painel: EstadoPainel;
}
