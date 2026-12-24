// O que a tela do Histórico recebe. Só tipos: a tela não leva o servidor junto.

/** Um segredo achado: onde está e um pedaço que não dá para usar. */
export interface Achado {
  arquivo: string;
  /** 0: o arquivo inteiro é de segredo, ou o segredo está na frase da versão. */
  linha: number;
  tipo: string;
  amostra: string;
  /** A frase da versão ainda não enviada em que ele está. */
  versao?: string;
}

export interface Mudanca {
  caminho: string;
  como: "novo" | "mudado" | "apagado";
}
/** Uma lista que pode vir cortada: `total` diz quantos são. */
export interface Resumo {
  /** Muda quando qualquer arquivo muda: salvar vale para o que o aluno viu. */
  marca: string;
  total: number;
  mudancas: Mudanca[];
  sugestao: string;
  /** Arquivos de segredo que ficam só neste PC. */
  soAqui: string[];
  /** Pastas que têm o próprio Git e por isso não entram. */
  outroGit: string[];
}

export interface Versao {
  id: string;
  frase: string;
  quando: number;
  enviada: boolean;
}
export interface Guardado {
  id: string;
  frase: string;
  quando: number;
}

/** Por que o Codey não mexe nas versões desta pasta. */
export type SemVersoes = "sem-git" | "dentro-de-outro" | "ligado-a-outro" | "pasta-grande" | "no-meio" | "sem-ramo" | "erro";

export interface EstadoVersoes {
  problema?: { tipo: SemVersoes; texto: string };
  resumo?: Resumo;
  versoes: Versao[];
  guardados: Guardado[];
  /** Versões que o GitHub ainda não tem, até onde este PC sabe. */
  faltaEnviar: number;
  repositorio: { dono: string; nome: string } | "outro-site" | null;
  /** Comandos de teste do projeto, para o aluno saber o que vai rodar. */
  testes: string[];
  testarAntes: boolean;
  nomeSugerido: string;
}

export type Envio =
  | { situacao: "enviado"; versoes: number }
  | { situacao: "ja-estava" | "sem-login" | "sem-repositorio" | "sem-internet" | "sem-permissao" | "nao-achei" | "github-na-frente" | "github-recusou" | "falhou"; texto: string }
  | { situacao: "segredo"; texto: string; achados: Achado[] };

export interface TrechoMudado extends Mudanca {
  /** Linhas com "+", "-" ou " " na frente e "@" entre os pedaços; vazio em imagem e em arquivo grande. */
  linhas: string[];
  cortado: boolean;
}

export type AvisoConta = "expirou" | "negado" | "venceu" | "sem-internet" | "indisponivel" | "cofre" | "saiu" | "saiu-so-aqui";
export interface EstadoConta {
  fase: "sem-app" | "fora" | "pedindo" | "codigo" | "dentro";
  aviso?: AvisoConta;
  codigo?: string;
  expiraEm?: number;
  semInternet?: boolean;
  nome?: string;
  /** Falso: entrou, mas ainda não deu ao Codey o acesso aos repositórios. */
  autorizado?: boolean;
  /** Onde dar esse acesso. */
  linkDeAcesso?: string;
}
