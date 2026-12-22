// Uma pergunta à IA do aluno, pelo programa dela (Claude ou Codex) e na conta que ele escolheu: a conversa da esfera e o
// plano do coordenador. É um turno só de conversa (OpcoesTurno.conversa): sem ferramenta, numa pasta vazia, nada salvo.
// Um pedido por vez de quem chama, com prazo, e nunca repete sozinho: cada tentativa gasta o limite do aluno.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DADOS } from "./config.js";
import { NOME_PROVEDOR, type ContaMotor, type InfoLimite, type Motor, type Provedor } from "./motores/contrato.js";
import { ocultarSegredos } from "./sessoes.js";

export type ContaDaPergunta = ContaMotor & { nome: string; provedor: Provedor };

export interface Pergunta {
  motor: Motor;
  conta: ContaDaPergunta;
  sistema: string;
  texto: string;
  sinal: AbortSignal;
  prazoMs: number;
  modelo?: string;
  esforco?: string;
  /** Pedaço novo da resposta, na ordem. */
  aoTexto?(pedaco: string): void;
  aoLimite?(info: InfoLimite): void;
}

export interface Resposta {
  ok: boolean;
  texto: string; // o que chegou, mesmo quando parou no meio
  motivo?: "cancelada" | "login" | "limite" | "prazo" | "falha";
  erro?: string; // frase pronta para o aluno; vazia quando ele mesmo cancelou
}

const ENCERRAR_MS = 6000; // depois de cancelar, quanto espera o programa da IA fechar
const LIMITE_NO_TEXTO = /\bhit your (?:[\w-]+ )*limit\b|usage limit reached|rate limit|\(429\)/i;

/** "Claude Pessoal", ou só o nome quando ele já diz de qual IA é a conta. */
export const nomeDaConta = (c: { nome: string; provedor: Provedor }) =>
  c.nome.toLowerCase().includes(NOME_PROVEDOR[c.provedor].toLowerCase()) ? c.nome : `${NOME_PROVEDOR[c.provedor]} ${c.nome}`;

export const semLoginNaConta = (c: { nome: string; provedor: Provedor }) =>
  `A conta ${nomeDaConta(c)} está sem login. Abra Ajustes, depois Contas, toque nela e escolha Entrar nesta conta.`;

function quandoVolta(ms: number | undefined): string {
  if (!ms || ms < Date.now()) return "";
  const d = new Date(ms);
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? ` Ele volta às ${hora}.` : ` Ele volta em ${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} às ${hora}.`;
}

export async function perguntar(p: Pergunta): Promise<Resposta> {
  const pasta = join(DADOS, "data", "esfera");
  const corte = new AbortController();
  const cortar = () => corte.abort();
  let venceu = false;
  const prazo = setTimeout(() => ((venceu = true), cortar()), p.prazoMs);
  if (p.sinal.aborted) cortar();
  p.sinal.addEventListener("abort", cortar, { once: true });

  let texto = "";
  let bloco = ""; // o que já foi entregue do bloco que está sendo escrito
  let inteiros: string[] = []; // blocos que chegaram sem pedaços: só valem se o turno terminar bem (podem ser um aviso do programa)
  let renovaEm: number | undefined;
  const entregar = (t: string) => {
    if (!t || corte.signal.aborted) return;
    texto += t;
    p.aoTexto?.(t);
  };

  try {
    mkdirSync(pasta, { recursive: true });
    const turno = p.motor.executarTurno({
      texto: p.texto,
      pasta,
      conta: { id: p.conta.id, pasta: p.conta.pasta },
      sinal: corte.signal,
      modelo: p.modelo,
      esforco: p.esforco,
      conversa: { sistema: p.sistema },
      eventos: {
        sessao() {},
        ferramenta() {},
        pedirPermissao: async () => ({ permitir: false }),
        parcial(t) {
          if (!t.startsWith(bloco)) bloco = "";
          if (!bloco && texto && !/\s$/.test(texto)) entregar("\n"); // bloco novo da mesma resposta
          entregar(t.slice(bloco.length));
          bloco = t;
        },
        texto(t) {
          if (bloco && t.startsWith(bloco)) entregar(t.slice(bloco.length));
          else if (!bloco) inteiros.push(t);
          bloco = "";
        },
        limite(info) {
          if (info.recusado) renovaEm = info.renovaEm;
          p.aoLimite?.(info);
        },
      },
    });
    const parou = new Promise<undefined>((ok) => corte.signal.addEventListener("abort", () => setTimeout(() => ok(undefined), ENCERRAR_MS).unref(), { once: true }));
    const r = await Promise.race([turno, parou]);

    if (p.sinal.aborted) return { ok: false, texto, motivo: "cancelada" };
    const ia = NOME_PROVEDOR[p.conta.provedor];
    if (venceu) return { ok: false, texto, motivo: "prazo", erro: `O ${ia} demorou demais e eu parei o pedido. Não tentei de novo sozinho.` };
    if (r?.ok) {
      if (!texto) for (const t of inteiros.length ? inteiros : [r.resumo ?? ""]) entregar(texto ? `\n${t}` : t);
      return { ok: true, texto };
    }
    const detalhe = r?.erro ?? "";
    if (r?.limiteAtingido || LIMITE_NO_TEXTO.test(detalhe))
      return { ok: false, texto, motivo: "limite", erro: `O limite de uso da conta ${nomeDaConta(p.conta)} acabou.${quandoVolta(renovaEm)}` };
    if (/sem login/i.test(detalhe)) return { ok: false, texto, motivo: "login", erro: semLoginNaConta(p.conta) };
    const doServidor = detalhe.match(/"message"\s*:\s*"([^"]{3,})"/)?.[1]; // o Codex às vezes repassa o JSON cru
    const curto = ocultarSegredos(doServidor ?? detalhe).replace(/^(?:(?:Erro|O turno terminou com erro|Codex|Claude Code returned an error result):\s*)+/, "").replace(/\s+/g, " ").trim().replace(/[.\s]+$/, "").slice(0, 200);
    return { ok: false, texto, motivo: "falha", erro: `O ${ia} parou antes de terminar${curto ? `: ${curto}` : ""}. Não tentei de novo sozinho.` };
  } catch (e) {
    return { ok: false, texto, motivo: "falha", erro: `Não consegui abrir o ${NOME_PROVEDOR[p.conta.provedor]}: ${ocultarSegredos((e as Error).message).slice(0, 200)}` };
  } finally {
    clearTimeout(prazo);
    p.sinal.removeEventListener("abort", cortar);
  }
}
