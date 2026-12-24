// A conexão com a ponte: sai do PC para fora, fala só a lista fechada dos contratos e volta sozinha quando cai.
import { WebSocket } from "ws";
import { lerDaNuvem, MAXIMO_BYTES_MENSAGEM, mensagemDoCodey, type MensagemDaNuvem, type MensagemDoCodey } from "../contratos/index.js";
import { balde } from "./balde.js";

export type SituacaoConexao =
  | "desligada"
  | "conectando"
  | "ligada"
  | "sem-conexao" // tentando de novo, com espera crescente
  | "suspensa" // conta suspensa: tenta a cada 10 minutos
  | "outro-lugar" // a mesma chave entrou em outro lugar
  | "excesso";

export const TEMPOS = {
  primeira: 1_000, // primeira espera; dobra a cada falha
  maxima: 60_000,
  estavel: 60_000, // conectado por este tempo, a espera volta à primeira
  silencio: 60_000, // sem nenhum ping da ponte
  suspensa: 10 * 60_000,
  pausa: 60_000, // outro lugar ou excesso
  entrar: 15_000,
};

export interface DepsConexao {
  ponte: string;
  chave: () => string | undefined;
  aoAbrir: () => void;
  aoReceber: (m: MensagemDaNuvem) => void;
  aoMudar: (s: SituacaoConexao) => void;
  /** A ponte não aceitou a chave: confere no portal. Devolve false quando a chave morreu e não há o que tentar. */
  conferirChave: () => Promise<boolean>;
  registrar?: (texto: string) => void;
  tempos?: Partial<typeof TEMPOS>;
  sortear?: () => number;
}

/** O que sai: só o que passa no esquema. Nada fora da lista chega ao fio, venha de onde vier. */
export function paraOFio(m: MensagemDoCodey): string | undefined {
  const r = mensagemDoCodey.safeParse(m);
  const bruto = r.success ? JSON.stringify(r.data) : undefined;
  return bruto && Buffer.byteLength(bruto) <= MAXIMO_BYTES_MENSAGEM ? bruto : undefined;
}

export function criarConexao(d: DepsConexao) {
  const t = { ...TEMPOS, ...d.tempos };
  const sortear = d.sortear ?? Math.random;
  const registrar = d.registrar ?? ((x: string) => console.log(`[portal] ${x}`));
  let situacao: SituacaoConexao = "desligada";
  let ws: WebSocket | undefined;
  let espera = t.primeira;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let esperando: string[] = []; // saída acima do ritmo que a ponte aceita
  let drenar: ReturnType<typeof setTimeout> | undefined;
  let podeMandar = balde(40, 8);

  const mudar = (s: SituacaoConexao) => {
    if (s === situacao) return;
    situacao = s;
    d.aoMudar(s);
  };

  function depois(ms: number, s: SituacaoConexao): void {
    mudar(s);
    clearTimeout(timer);
    timer = setTimeout(conectar, ms);
    timer.unref();
  }
  /** Entre metade e o valor inteiro: quando a ponte reinicia, os computadores não voltam todos juntos. */
  function tentarDeNovo(): void {
    const ms = espera * (0.5 + sortear() * 0.5);
    espera = Math.min(espera * 2, t.maxima);
    depois(ms, "sem-conexao");
  }

  async function chaveRecusada(): Promise<void> {
    mudar("sem-conexao");
    const viva = await d.conferirChave().catch(() => true);
    if (situacao === "sem-conexao" && viva) tentarDeNovo();
  }

  function caiu(codigo: number, http?: number): void {
    esperando = [];
    clearTimeout(drenar);
    drenar = undefined;
    if (http === 401 || codigo === 4401) return void chaveRecusada();
    if (http === 403 || codigo === 4403) return depois(t.suspensa, "suspensa");
    if (codigo === 4409) return depois(t.pausa, "outro-lugar");
    if (http === 429 || codigo === 4429) {
      registrar("excesso de mensagens ou de entradas: esperando antes de voltar");
      return depois(t.pausa, "excesso");
    }
    if (codigo === 1009) registrar("a ponte recusou uma mensagem grande demais, que não será repetida");
    tentarDeNovo();
  }

  function conectar(): void {
    const chave = d.chave();
    if (!chave) return desligar();
    if (situacao !== "sem-conexao") mudar("conectando");
    let acabou = false;
    let http: number | undefined;
    let mudo: ReturnType<typeof setTimeout> | undefined;
    let estavel: ReturnType<typeof setTimeout> | undefined;
    // Quem manda demais é cortado antes de qualquer validação custar caro.
    const cabe = balde(60, 6);
    const cabePing = balde(60, 6);
    const s = (ws = new WebSocket(`${d.ponte}/codey`, {
      headers: { Authorization: `Bearer ${chave}` },
      handshakeTimeout: t.entrar,
      maxPayload: MAXIMO_BYTES_MENSAGEM,
      perMessageDeflate: false,
      followRedirects: false,
    }));
    const fim = (codigo: number) => {
      if (acabou) return;
      acabou = true;
      clearTimeout(mudo);
      clearTimeout(estavel);
      s.terminate();
      if (ws !== s) return; // desligada ou trocada: não é mais desta conexão
      ws = undefined;
      caiu(codigo, http);
    };
    const ouviu = () => {
      clearTimeout(mudo);
      mudo = setTimeout(() => fim(1006), t.silencio);
      mudo.unref();
    };
    s.on("unexpected-response", (req, r) => {
      http = r.statusCode;
      req.destroy();
      fim(1006);
    });
    s.on("open", () => {
      if (acabou || ws !== s) return;
      ouviu();
      estavel = setTimeout(() => (espera = t.primeira), t.estavel);
      estavel.unref();
      podeMandar = balde(40, 8);
      mudar("ligada");
      d.aoAbrir();
    });
    s.on("ping", () => (cabePing() ? ouviu() : fim(4429)));
    s.on("message", (bruto: Buffer, binario: boolean) => {
      if (acabou || ws !== s) return;
      if (!cabe()) return fim(4429);
      if (binario) return registrar("mensagem recusada: formato binário");
      const lida = lerDaNuvem(bruto);
      if (!lida.ok) return registrar(`mensagem recusada: ${lida.motivo}`);
      try {
        d.aoReceber(lida.mensagem);
      } catch (e) {
        registrar(`falha ao tratar ${lida.mensagem.tipo}: ${(e as Error).name}`);
      }
    });
    s.on("close", (codigo) => fim(codigo));
    s.on("error", () => fim(1006));
  }

  function escoar(): void {
    drenar = undefined;
    while (esperando.length && ws?.readyState === WebSocket.OPEN && podeMandar()) ws.send(esperando.shift()!);
    if (esperando.length) (drenar = setTimeout(escoar, 150)).unref();
  }

  function desligar(): void {
    clearTimeout(timer);
    clearTimeout(drenar);
    drenar = undefined;
    esperando = [];
    espera = t.primeira;
    const s = ws;
    ws = undefined;
    if (s?.readyState === WebSocket.OPEN) s.close(1000);
    else s?.terminate();
    mudar("desligada");
  }

  return {
    situacao: () => situacao,
    ligar(): void {
      if (situacao === "desligada") conectar();
    },
    /** O aluno pediu para tentar já, sem esperar o relógio. */
    tentarAgora(): void {
      if (situacao === "desligada" || situacao === "ligada" || ws) return;
      clearTimeout(timer);
      conectar();
    },
    desligar,
    /** Nada fica guardado com a conexão caída: a tela remota mostra o agora. */
    mandar(m: MensagemDoCodey): boolean {
      const bruto = paraOFio(m);
      if (!bruto || ws?.readyState !== WebSocket.OPEN || esperando.length >= 200) return false;
      esperando.push(bruto);
      if (!drenar) escoar();
      return true;
    },
  };
}
export type Conexao = ReturnType<typeof criarConexao>;
