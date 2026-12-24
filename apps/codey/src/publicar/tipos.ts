// O que a tela de Publicar recebe. Só tipos: a tela não leva o servidor junto.

export type AvisoNuvem = "expirou" | "negado" | "sem-internet" | "indisponivel" | "cofre" | "saiu" | "saiu-so-aqui";
export interface ContaNaNuvem {
  id: string;
  nome: string;
}
export interface EstadoNuvem {
  fase: "fora" | "esperando" | "escolher" | "dentro";
  aviso?: AvisoNuvem;
  /** O login pelo site da Cloudflare está ligado neste Codey. */
  peloSite: boolean;
  /** Onde criar o token, com as permissões já marcadas. */
  criarToken: string;
  /** Na espera do login pelo site: a página que o aluno abre. */
  autorizar?: string;
  /** Mais de uma conta: qual usar. Vazia: o token não diz a conta, e o aluno cola o código dela. */
  contas?: ContaNaNuvem[];
  nome?: string;
  porToken?: boolean;
}

export interface ArquivoQueFica {
  caminho: string;
  motivo: string;
}
export interface Site {
  /** Muda quando qualquer arquivo do site muda: publicar vale para a lista que o aluno viu. */
  marca: string;
  /** A pasta pronta que o aluno escolheu (vazia: a do projeto, mesmo com uma parte de servidor). Sem ela: projeto comum. */
  pasta?: string;
  arquivos: { caminho: string; tamanho: number }[];
  total: number;
  bytes: number;
  fica: ArquivoQueFica[];
  avisos: string[];
}
export type ProblemaDoSite = "sem-pagina" | "montagem" | "servidor" | "pasta-grande" | "muitos-arquivos" | "arquivo-grande" | "erro";
/** Uma pasta com página pronta que o aluno pode escolher publicar. */
export interface PastaPronta {
  pasta: string;
  quando: number;
}

export type FaseDoEnvio = "conferindo" | "enviando" | "publicando" | "testando";
export type MotivoDaFalha =
  | "sem-internet" | "sem-login" | "sem-permissao" | "calma" | "fora-do-ar" | "recusou" | "nome-existe" | "nome-ocupado" | "ligado-ao-git" | "outra-conta" | "falhou";
export interface Falha {
  motivo: MotivoDaFalha;
  texto: string;
  nome?: string;
}
export interface Andamento {
  fase: FaseDoEnvio | "pronto" | "falhou";
  arquivos: number;
  enviados: number;
  bytes: number;
  bytesEnviados: number;
  falha?: Falha;
}
export interface Publicado {
  nome: string;
  endereco: string;
  /** Sem data: o endereço foi criado, mas nada chegou lá ainda. */
  quando?: number;
  /** Há mudança nos arquivos depois da última publicação. */
  mudou: boolean;
  /** Já foi publicado, mas o endereço ainda não respondeu. */
  esperando: boolean;
  /** Este Codey criou o endereço, então pode tirá-lo do ar. */
  daqui: boolean;
  /** Foi publicado por uma conta diferente da que está conectada. */
  outraConta: boolean;
  /** A página deste site no painel da Cloudflare. */
  painel: string;
}
export interface EstadoPublicar {
  problema?: { tipo: ProblemaDoSite; texto: string; prontas: PastaPronta[] };
  site?: Site;
  publicado?: Publicado;
  andamento?: Andamento;
  nomeSugerido: string;
}
