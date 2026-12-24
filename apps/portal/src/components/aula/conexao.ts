// A consulta da aula: pergunta de tempos em tempos, aceita "nada mudou" e volta sozinha quando a internet cai.
// Sem React e sem DOM: o teste dos 30 celulares usa este mesmo arquivo.

export type Deps = {
  buscar: (url: string, init: RequestInit) => Promise<Response>;
  visivel: () => boolean;
  sortear: () => number;
  agendar: (f: () => void, ms: number) => unknown;
  cancelar: (t: unknown) => void;
};

export type Situacao = "ligada" | "sem-rede" | "sem-acesso" | "sair";

export const INTERVALO_DO_CELULAR = 3000;
const ESCONDIDA_MS = 20_000;
const ESPERA_MAXIMA_MS = 10_000;

export function criarConsulta<T>(
  deps: Deps,
  opcoes: { url: () => string; intervalo: number; escondida?: number; aoReceber: (estado: T) => void; aoMudarSituacao: (s: Situacao) => void },
) {
  let timer: unknown;
  let ligada = false;
  let voando: Promise<void> | null = null;
  let deNovo = false;
  let falhas = 0;
  let situacao: Situacao = "ligada";
  let ultimo = { url: "", etag: "" };

  const mudar = (s: Situacao) => {
    if (s !== situacao) opcoes.aoMudarSituacao((situacao = s));
  };

  /** Sorteado em volta do intervalo, para a turma toda não perguntar no mesmo instante. */
  const proxima = () => {
    if (!deps.visivel()) return (opcoes.escondida ?? ESCONDIDA_MS) * (0.8 + 0.4 * deps.sortear());
    const base = falhas ? Math.min(ESPERA_MAXIMA_MS, opcoes.intervalo * 2 ** (falhas - 1)) : opcoes.intervalo;
    return base * (0.8 + 0.4 * deps.sortear());
  };

  async function consultar() {
    const url = opcoes.url();
    const controle = new AbortController();
    const prazo = deps.agendar(() => controle.abort(), 8000);
    try {
      const r = await deps.buscar(url, { cache: "no-store", signal: controle.signal, headers: ultimo.url === url && ultimo.etag ? { "If-None-Match": ultimo.etag } : {} });
      if (r.status === 401) return parar("sair");
      if (r.status === 403 || r.status === 404) return parar("sem-acesso");
      if (r.status !== 304) {
        if (!r.ok) throw new Error(String(r.status));
        const corpo = (await r.json()) as T;
        // A pergunta mudou enquanto a resposta vinha (o aluno trocou de slide): esta não serve mais.
        if (url !== opcoes.url()) return void (deNovo = true);
        ultimo = { url, etag: r.headers.get("etag") ?? "" };
        opcoes.aoReceber(corpo);
      }
      falhas = 0;
      mudar("ligada");
    } catch {
      falhas++;
      mudar("sem-rede");
    } finally {
      deps.cancelar(prazo);
    }
  }

  function parar(motivo: Situacao) {
    ligada = false;
    deps.cancelar(timer);
    mudar(motivo);
  }

  /** Pergunta já. Se uma pergunta está no ar, faz outra logo depois dela. */
  function agora(): Promise<void> {
    if (!ligada) return Promise.resolve();
    if (voando) {
      deNovo = true;
      return voando;
    }
    deps.cancelar(timer);
    voando = consultar().then(() => {
      voando = null;
      if (!ligada) return;
      if (deNovo) {
        deNovo = false;
        return agora();
      }
      timer = deps.agendar(() => void agora(), proxima());
    });
    return voando;
  }

  return {
    ligar() {
      ligada = true;
      return agora();
    },
    agora,
    desligar() {
      ligada = false;
      deps.cancelar(timer);
    },
  };
}
