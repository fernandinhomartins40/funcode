// A ligação da tela com a ponte: um bilhete por conexão, espera sorteada entre tentativas e um destino para cada
// código de fechamento (docs/PONTE.md). Sem React e com tudo que é de fora trocável, para os testes.
import { mensagemParaTela, type MensagemDaTela, type MensagemParaTela } from "@funcode/contratos";

export type Elo = "conectando" | "ligada" | "reconectando" | "sem-internet" | "pausada" | "sessao" | "suspensa" | "indisponivel";
/** Daqui a tela não sai sozinha: só recarregando a página. */
const FIM: ReadonlySet<Elo> = new Set<Elo>(["sessao", "suspensa"]);

export interface Socket {
  readyState: number;
  send(t: string): void;
  close(codigo?: number): void;
  onopen: unknown;
  onclose: ((e: { code: number }) => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onerror: unknown;
}

export interface Deps {
  /** `POST /api/ponte/bilhete`. Lança quando não há rede. */
  pedirBilhete: () => Promise<{ status: number; corpo?: { url?: unknown; protocolos?: unknown } }>;
  abrir: (url: string, protocolos: string[]) => Socket;
  online: () => boolean;
  aoMudar: (elo: Elo) => void;
  aoReceber: (m: MensagemParaTela) => void;
  sortear?: () => number;
  agora?: () => number;
  agendar?: (f: () => void, ms: number) => unknown;
  cancelar?: (t: unknown) => void;
}

/** 1 s, dobrando até 60 s, sorteada entre a metade e o valor inteiro: sem o sorteio, todos voltam juntos. */
export const espera = (tentativa: number, sorte: number): number => {
  const teto = Math.min(60_000, 1000 * 2 ** Math.min(tentativa, 6));
  return Math.round(teto / 2 + (teto / 2) * sorte);
};

export function criarConexaoDaTela(d: Deps) {
  const sortear = d.sortear ?? Math.random;
  const agora = d.agora ?? Date.now;
  const agendar = d.agendar ?? ((f: () => void, ms: number) => setTimeout(f, ms));
  const cancelar = d.cancelar ?? ((t: unknown) => clearTimeout(t as ReturnType<typeof setTimeout>));

  let elo: Elo = "conectando";
  let ws: Socket | undefined;
  let vez = 0; // muda a cada tentativa: resposta e evento atrasados não valem
  let relogio: unknown;
  let falhas = 0;
  let ligadaEm = 0;
  let pausada = false; // a aba está escondida, ou a ponte fechou por inatividade

  const mudar = (novo: Elo) => {
    if (novo === elo) return;
    elo = novo;
    d.aoMudar(novo);
  };
  const soltar = () => {
    vez++;
    cancelar(relogio);
    const velho = ws;
    ws = undefined;
    if (velho) {
      velho.onclose = velho.onmessage = null;
      velho.close(1000);
    }
  };
  const depois = (ms: number) => {
    cancelar(relogio);
    relogio = agendar(() => void conectar(), ms);
  };
  const tentarDeNovo = (minimo = 0) => {
    mudar(d.online() ? "reconectando" : "sem-internet");
    depois(Math.max(minimo, espera(falhas++, sortear())));
  };

  async function conectar(): Promise<void> {
    if (pausada || FIM.has(elo)) return;
    soltar();
    const minha = vez;
    if (!d.online()) return mudar("sem-internet");
    let r: Awaited<ReturnType<Deps["pedirBilhete"]>>;
    try {
      r = await d.pedirBilhete();
    } catch {
      if (minha === vez) tentarDeNovo();
      return;
    }
    if (minha !== vez) return;
    if (r.status === 401) return mudar("sessao");
    if (r.status === 403) return mudar("suspensa");
    if (r.status === 429) return tentarDeNovo(60_000);
    if (r.status === 503) {
      mudar("indisponivel");
      return depois(60_000);
    }
    const { url, protocolos } = r.corpo ?? {};
    if (r.status !== 200 || typeof url !== "string" || !Array.isArray(protocolos)) return tentarDeNovo();
    let novo: Socket;
    try {
      novo = d.abrir(url, protocolos.map(String));
    } catch {
      return tentarDeNovo();
    }
    ws = novo;
    novo.onopen = () => {
      if (minha !== vez) return;
      ligadaEm = agora();
      mudar("ligada");
    };
    novo.onerror = () => {}; // o "close" vem em seguida
    novo.onmessage = (e) => {
      if (minha !== vez || typeof e.data !== "string") return;
      let dados: unknown;
      try {
        dados = JSON.parse(e.data);
      } catch {
        return;
      }
      // Só o que está no contrato chega à tela.
      const lida = mensagemParaTela.safeParse(dados);
      if (lida.success) d.aoReceber(lida.data);
    };
    novo.onclose = (e) => {
      if (minha !== vez) return;
      ws = undefined;
      // Um minuto de pé zera a contagem das falhas.
      if (ligadaEm && agora() - ligadaEm >= 60_000) falhas = 0;
      ligadaEm = 0;
      if (e.code === 4403) return mudar("suspensa");
      if (e.code === 4408) {
        pausada = true;
        return mudar("pausada");
      }
      // 4401: sessão encerrada ou vencida. Quem confirma é o pedido de outro bilhete.
      tentarDeNovo(e.code === 4429 ? 60_000 : 0);
    };
  }

  return {
    elo: () => elo,
    ligar: () => void conectar(),
    /** Aba escondida: solta a ligação, para o aviso no celular valer. */
    pausar(): void {
      if (pausada || FIM.has(elo)) return;
      pausada = true;
      soltar();
      mudar("pausada");
    },
    /** Aba de volta, internet de volta ou toque em "Tentar agora". */
    retomar(): void {
      if (FIM.has(elo) || elo === "ligada") return;
      pausada = false;
      falhas = 0;
      mudar(d.online() ? "reconectando" : "sem-internet");
      void conectar();
    },
    caiuARede(): void {
      if (FIM.has(elo) || pausada) return;
      soltar();
      mudar("sem-internet");
    },
    enviar(m: MensagemDaTela): boolean {
      if (elo !== "ligada" || ws?.readyState !== 1) return false;
      ws.send(JSON.stringify(m));
      return true;
    },
    encerrar(): void {
      pausada = true;
      soltar();
    },
  };
}
export type ConexaoDaTela = ReturnType<typeof criarConexaoDaTela>;
