// A missão que o professor abriu na aula ao vivo. O Codey pergunta ao portal, com a chave do aparelho, e a tela mostra um
// convite. Aqui nada é criado, aberto nem executado: quem começa é o aluno, pelo mesmo caminho de sempre.
// Para o portal vão a resposta ao convite e, na ajuda, o número do passo. O professor não manda mais nada por aqui.
import { aulaParaOCodey, type ConviteDaAula, type DoCodeyParaAula } from "../contratos/index.js";
import type { Pedir } from "./http.js";

export interface AulaNaTela {
  /** Some da tela quando a missão fecha, a aula acaba ou o aluno responde. */
  convite?: { id: string; missao: { id: string; versao: number; titulo?: string } };
  /** A missão da aula continua aberta: dá para pedir ajuda nela. */
  missao?: { id: string; ajuda: ConviteDaAula["ajuda"] };
  /** O portal não respondeu na última vez: o que está na tela pode ter mudado. */
  semInternet?: boolean;
}
export type Resultado = { ok: true } | { ok: false; motivo: "fechou" | "sem-internet" | "nao-deu" };

export const RITMO_DA_AULA = { aoVivo: 5_000, semAula: 15_000, semResposta: 10_000, parado: 5 * 60_000 };

interface Deps {
  pedir: Pedir;
  chave: () => string | undefined;
  titulo: (id: string, versao: number) => string | undefined;
  aoMudar: () => void;
  /** 401: outra parte pergunta ao portal se a chave foi revogada. */
  chaveRecusada: () => void;
  /** O portal respondeu: há internet. */
  respondeu: () => void;
  ritmo?: Partial<typeof RITMO_DA_AULA>;
}

export function criarAula(d: Deps) {
  const ritmo = { ...RITMO_DA_AULA, ...d.ritmo };
  let convite: ConviteDaAula | null = null;
  let semInternet = false;
  let relogio: ReturnType<typeof setTimeout> | undefined;
  let ligada = false;
  let vez = 0; // muda a cada resposta enviada e a cada troca de conta: pergunta que já ia não vale mais
  const fechados = new Set<string>(); // o aluno tirou da tela
  const recusas = new Set<string>(); // "agora não" que o portal ainda não confirmou

  const parar = () => clearTimeout(relogio);
  function marcar(ms: number): void {
    parar();
    if (!ligada) return;
    // Uma sala inteira que volta da queda de internet não pergunta no mesmo instante.
    relogio = setTimeout(() => void perguntar(), ms * (0.85 + Math.random() * 0.3));
    relogio.unref();
  }
  function receber(dados: unknown): boolean {
    const lido = aulaParaOCodey.safeParse(dados);
    if (!lido.success) return false;
    convite = lido.data.convite;
    semInternet = false;
    if (convite?.resposta) recusas.delete(convite.id);
    d.aoMudar();
    d.respondeu();
    marcar(lido.data.aula ? ritmo.aoVivo : ritmo.semAula);
    return true;
  }

  async function perguntar(): Promise<void> {
    const minha = d.chave();
    if (!ligada || !minha) return;
    const desta = ++vez;
    const r = await d.pedir("GET", "/api/codey/aula", { chave: minha });
    if (desta !== vez || d.chave() !== minha) return;
    if (r.status === 200 && receber(r.dados)) {
      // Recusou sem internet: conta ao professor agora.
      if (convite && !convite.resposta && recusas.has(convite.id)) void mandar({ versao: 1, tipo: "resposta-ao-convite", convite: convite.id, resposta: "recusou" });
      return;
    }
    if (r.status === 0 || r.status >= 500 || r.status === 429) {
      semInternet = r.status !== 429;
      d.aoMudar();
      return marcar(r.status === 429 ? ritmo.parado / 5 : ritmo.semResposta);
    }
    // Portal antigo, sem esta função, conta suspensa ou chave recusada: não há convite, e o resto do Codey segue igual.
    convite = null;
    semInternet = false;
    d.aoMudar();
    if (r.status === 401) d.chaveRecusada();
    marcar(ritmo.parado);
  }

  async function mandar(corpo: DoCodeyParaAula): Promise<Resultado> {
    const minha = d.chave();
    if (!minha) return { ok: false, motivo: "fechou" };
    const desta = ++vez;
    parar();
    const r = await d.pedir("POST", "/api/codey/aula", { chave: minha, corpo });
    if (d.chave() !== minha) return { ok: false, motivo: "fechou" };
    const atual = desta === vez;
    if (r.status === 200) {
      if (atual && !receber(r.dados)) marcar(0);
      return { ok: true };
    }
    if (atual) {
      if (r.status === 404 && convite?.id === corpo.convite) convite = null;
      if (r.status === 0) semInternet = true;
      d.aoMudar();
      marcar(ritmo.semResposta);
    }
    if (r.status === 401) d.chaveRecusada();
    return { ok: false, motivo: r.status === 404 ? "fechou" : r.status === 0 ? "sem-internet" : "nao-deu" };
  }

  return {
    ligar(): void {
      if (ligada) return;
      ligada = true;
      void perguntar();
    },
    /** A conta saiu deste computador: nada dela fica na tela nem na memória. */
    desligar(): void {
      ligada = false;
      vez++;
      parar();
      convite = null;
      semInternet = false;
      fechados.clear();
      recusas.clear();
    },
    /** A internet voltou ou a ponte ligou de novo. */
    agora: () => void perguntar(),
    estado(): AulaNaTela | undefined {
      if (!convite) return undefined;
      const { id, missao, resposta, ajuda } = convite;
      const titulo = d.titulo(missao.id, missao.versao);
      return {
        ...(!resposta && !fechados.has(id) && { convite: { id, missao: { ...missao, ...(titulo && { titulo }) } } }),
        missao: { id: missao.id, ajuda },
        ...(semInternet && { semInternet }),
      };
    },
    /** Começar só vale com o sim do portal: a aula pode ter acabado com o convite na tela. */
    comecar: (id: string): Promise<Resultado> => mandar({ versao: 1, tipo: "resposta-ao-convite", convite: id, resposta: "comecou" }),
    /** Agora não: sai da tela na hora, com ou sem internet. */
    recusar(id: string): void {
      if (convite?.id !== id) return;
      fechados.add(id);
      recusas.add(id);
      d.aoMudar();
      void mandar({ versao: 1, tipo: "resposta-ao-convite", convite: id, resposta: "recusou" });
    },
    /** Este Codey não tem a missão: o aviso sai da tela sem contar como recusa. */
    dispensar(id: string): void {
      fechados.add(id);
      d.aoMudar();
    },
    /** Sem internet o pedido não fica guardado: ajuda que chega meia hora depois não ajuda ninguém. */
    async pedirAjuda(passo: number): Promise<Resultado> {
      return convite ? mandar({ versao: 1, tipo: "pedir-ajuda", convite: convite.id, passo }) : { ok: false, motivo: "fechou" };
    },
    async cancelarAjuda(): Promise<Resultado> {
      return convite ? mandar({ versao: 1, tipo: "cancelar-ajuda", convite: convite.id }) : { ok: false, motivo: "fechou" };
    },
  };
}
