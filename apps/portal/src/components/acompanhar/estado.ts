// O que a tela sabe: os computadores, a conversa desde que abriu e o que foi mandado e ainda não se confirmou.
// Só memória: nada daqui vai para o banco nem para o armazenamento do navegador.
import type { MensagemDoCodey, MensagemParaTela } from "@funcode/contratos";

export type Situacao = Extract<MensagemDoCodey, { tipo: "situacao" }>;
export type Pedido = Extract<MensagemDoCodey, { tipo: "pedido" }>;
export type Fala = { n: number } & ({ autor: "aluno" | "ia"; texto: string } | { autor: "lacuna" });

export interface Computador {
  id: string;
  nome: string;
  ligado: boolean;
  ultimoContato: string | null;
  situacao: Situacao | null;
  pedido: Pedido | null;
  falas: Fala[];
}

/** `saindo`: na tela. `no-pc`: a ponte entregou. `sem-resposta`: passou o tempo e nada mudou. */
export type Fase = "saindo" | "no-pc" | "sem-resposta";
type Base = { envio: number; aparelho: string; fase: Fase };
export type Operacoes = {
  resposta?: Base & { pedido: string; resposta: "permitir" | "negar" };
  parada?: Base;
  mensagem?: Base & { texto: string };
};
export type Tipo = keyof Operacoes;

export interface Estado {
  /** Nulo até a primeira lista chegar. */
  computadores: Computador[] | null;
  ops: Operacoes;
  /** Frase curta sobre o que acabou de acontecer, com o computador a que se refere. */
  nota?: { aparelho: string; tom: "ok" | "atencao"; texto: string };
  /** Mensagem que não saiu: volta para a caixa de texto. */
  devolvida?: { aparelho: string; texto: string };
  serie: number;
}

export const INICIAL: Estado = { computadores: null, ops: {}, serie: 0 };
const MAXIMO_DE_FALAS = 60;

export type Acao =
  | { tipo: "chegou"; mensagem: MensagemParaTela }
  | { tipo: "responder"; envio: number; aparelho: string; pedido: string; resposta: "permitir" | "negar" }
  | { tipo: "parar"; envio: number; aparelho: string }
  | { tipo: "mandar"; envio: number; aparelho: string; texto: string }
  | { tipo: "demorou"; qual: Tipo; envio: number }
  | { tipo: "nao-saiu"; aparelho: string }
  | { tipo: "caiu" }
  | { tipo: "limpar-nota" }
  | { tipo: "devolvida-lida" };

const MOTIVOS: Record<string, string> = {
  "aparelho-desligado": "O computador está desligado. Nada foi enviado.",
  devagar: "Muitos envios seguidos. Espere alguns segundos e tente de novo.",
  "tente-de-novo": "Não deu para enviar agora. Tente de novo.",
  "mensagem-invalida": "Não deu para enviar. Recarregue a página.",
};

const parada = (s: Situacao | null) => !!s && s.ia !== "trabalhando" && s.ia !== "esperando-permissao";

/** O que a situação nova confirma. Só vale com o computador ligado: pedido que some com ele desligado não foi atendido. */
function conferir(e: Estado, pc: Computador): Estado {
  if (!pc.ligado) return e;
  const { resposta, parada: parar } = e.ops;
  if (resposta?.aparelho === pc.id && pc.pedido?.pedido !== resposta.pedido) {
    const { resposta: _, ...ops } = e.ops;
    return { ...e, ops, nota: { aparelho: pc.id, tom: "ok", texto: "O pedido foi encerrado no computador." } };
  }
  if (parar?.aparelho === pc.id && parada(pc.situacao)) {
    const { parada: _, ...ops } = e.ops;
    return { ...e, ops, nota: { aparelho: pc.id, tom: "ok", texto: "A IA parou." } };
  }
  return e;
}

/** Trocou de projeto no PC: a conversa anterior era de outro. */
const falasDe = (antes: Computador | undefined, situacao: Situacao | null): Fala[] =>
  !antes || (antes.situacao && situacao && antes.situacao.projeto !== situacao.projeto) ? [] : antes.falas;

function daPonte(e: Estado, m: MensagemParaTela): Estado {
  if (m.tipo === "enviado") {
    const ops = { ...e.ops };
    for (const k of Object.keys(ops) as Tipo[]) if (ops[k]!.envio === m.envio && ops[k]!.fase === "saindo") ops[k] = { ...ops[k]!, fase: "no-pc" } as never;
    return { ...e, ops };
  }
  if (m.tipo === "recusado") {
    const ops = { ...e.ops };
    let { nota, devolvida } = e;
    for (const k of Object.keys(ops) as Tipo[]) {
      const op = ops[k]!;
      // Sem número: a ponte nem leu. Vale para o que ainda não tinha saído.
      if (m.envio === null ? op.fase !== "saindo" : op.envio !== m.envio) continue;
      nota = { aparelho: op.aparelho, tom: "atencao", texto: MOTIVOS[m.motivo]! };
      if (k === "mensagem") devolvida = { aparelho: op.aparelho, texto: e.ops.mensagem!.texto };
      delete ops[k];
    }
    return { ...e, ops, nota, devolvida };
  }
  if (m.tipo === "aparelhos") {
    let novo: Estado = e;
    const computadores = m.aparelhos.map((a) => {
      const antes = e.computadores?.find((c) => c.id === a.id);
      return { ...a, falas: falasDe(antes, a.situacao) };
    });
    novo = { ...novo, computadores };
    for (const k of Object.keys(novo.ops) as Tipo[]) {
      const op = novo.ops[k]!;
      const pc = computadores.find((c) => c.id === op.aparelho);
      if (pc?.ligado) continue;
      const ops = { ...novo.ops };
      delete ops[k];
      novo = { ...novo, ops, nota: { aparelho: op.aparelho, tom: "atencao", texto: "O computador desligou antes de confirmar." } };
    }
    for (const pc of computadores) novo = conferir(novo, pc);
    return novo;
  }
  const antes = e.computadores?.find((c) => c.id === m.aparelho);
  if (!antes) return e;
  const msg = m.mensagem;
  let pc = antes;
  let novo = e;
  if (msg.tipo === "situacao") {
    pc = { ...pc, situacao: msg, falas: falasDe(pc, msg), pedido: msg.ia === "esperando-permissao" ? pc.pedido : null };
  } else if (msg.tipo === "pedido") {
    pc = { ...pc, pedido: msg };
    // Pedido novo: a frase sobre o anterior já não diz nada.
    if (novo.nota?.aparelho === pc.id) novo = { ...novo, nota: undefined };
    // O mesmo pedido com outro texto: algo mudou no computador, e a resposta para o texto antigo não valeu.
    if (antes.pedido?.pedido === msg.pedido && antes.pedido.resumo !== msg.resumo) {
      const { resposta, ...ops } = novo.ops;
      novo = { ...novo, ops: resposta?.aparelho === pc.id ? ops : novo.ops, nota: { aparelho: pc.id, tom: "atencao", texto: "O pedido mudou no computador. Leia de novo antes de responder." } };
    }
  } else if (msg.tipo === "fala") {
    const serie = e.serie + 1;
    pc = { ...pc, falas: [...pc.falas, { n: serie, autor: msg.autor, texto: msg.texto }].slice(-MAXIMO_DE_FALAS) };
    novo = { ...novo, serie };
    // A própria mensagem voltando pela conversa é a confirmação de que o Codey a recebeu.
    if (msg.autor === "aluno" && novo.ops.mensagem?.aparelho === pc.id) {
      const { mensagem: _, ...ops } = novo.ops;
      novo = { ...novo, ops };
    }
  } else {
    return { ...e, nota: { aparelho: m.aparelho, tom: "ok", texto: `Passo ${msg.missao.passo} da missão concluído.` } };
  }
  novo = { ...novo, computadores: novo.computadores!.map((c) => (c.id === pc.id ? pc : c)) };
  return conferir(novo, pc);
}

export function reduzir(e: Estado, a: Acao): Estado {
  switch (a.tipo) {
    case "chegou":
      return daPonte(e, a.mensagem);
    case "responder":
      return { ...e, nota: undefined, ops: { ...e.ops, resposta: { envio: a.envio, aparelho: a.aparelho, pedido: a.pedido, resposta: a.resposta, fase: "saindo" } } };
    case "parar":
      return { ...e, nota: undefined, ops: { ...e.ops, parada: { envio: a.envio, aparelho: a.aparelho, fase: "saindo" } } };
    case "mandar":
      return { ...e, nota: undefined, ops: { ...e.ops, mensagem: { envio: a.envio, aparelho: a.aparelho, texto: a.texto, fase: "saindo" } } };
    case "demorou": {
      const op = e.ops[a.qual];
      if (!op || op.envio !== a.envio || op.fase === "sem-resposta") return e;
      return { ...e, ops: { ...e.ops, [a.qual]: { ...op, fase: "sem-resposta" } } };
    }
    case "nao-saiu":
      return { ...e, nota: { aparelho: a.aparelho, tom: "atencao", texto: "Sem ligação agora. Nada foi enviado." } };
    case "caiu": {
      const computadores = e.computadores?.map((c) =>
        c.falas.length && c.falas.at(-1)!.autor !== "lacuna" ? { ...c, falas: [...c.falas, { n: e.serie + 1, autor: "lacuna" as const }] } : c,
      );
      // O que estava no ar fica sem confirmação: não dá para saber se chegou.
      const ops = Object.fromEntries(Object.entries(e.ops).map(([k, o]) => [k, { ...o, fase: "sem-resposta" }])) as Operacoes;
      return { ...e, serie: e.serie + 1, computadores: computadores ?? null, ops };
    }
    case "limpar-nota":
      return { ...e, nota: undefined };
    case "devolvida-lida":
      return { ...e, devolvida: undefined };
  }
}

/** O computador a mostrar quando a pessoa ainda não escolheu. */
export const computadorInicial = (lista: Computador[], pedido?: string): string | undefined =>
  (lista.find((c) => c.id === pedido) ?? lista.find((c) => c.pedido) ?? lista.find((c) => c.ligado) ?? lista[0])?.id;

const NO_PC = "Para autorizar, veja no computador.";
/** O Codey diz no resumo quando de longe só dá para negar. */
export function lerResumo(resumo: string): { texto: string; soNoPc: boolean } {
  const soNoPc = resumo.includes(NO_PC);
  return { soNoPc, texto: soNoPc ? resumo.replace(NO_PC, "").trim() : resumo };
}
