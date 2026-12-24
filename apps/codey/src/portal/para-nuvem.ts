// O que sai do PC para a tela remota: a situação, a conversa e um resumo do pedido de permissão.
// Caminho, conteúdo de arquivo, saída de comando e credencial ficam aqui.
import { basename } from "node:path";
import { limparParaNuvem, MAXIMO_FALA, nomeProjeto, type MensagemDoCodey } from "../contratos/index.js";
import type { Provedor } from "../motores/contrato.js";
import { resumirComando } from "./comando.js";
import { prepararFala } from "./conversa.js";
import { noProjeto } from "./no-projeto.js";
import type { EntradaLinha, ProjetoResumo, Status } from "../tipos.js";

type Situacao = Extract<MensagemDoCodey, { tipo: "situacao" }>;
type Fala = Extract<MensagemDoCodey, { tipo: "fala" }>;
type Pedido = Extract<MensagemDoCodey, { tipo: "pedido" }>;

/** O nome do projeto como a nuvem o conhece: sem os sinais que fariam uma pasta passar por nome. */
export function nomeParaNuvem(nome: string): string {
  const limpo = nome.replace(/[\\/:*?"<>|\p{C}]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80).trim();
  return nomeProjeto.safeParse(limpo).success ? limpo : "Projeto";
}

const IA: Record<Status, Situacao["ia"]> = {
  parado: "pronta",
  pronto: "pronta",
  trabalhando: "trabalhando",
  aguardando_permissao: "esperando-permissao",
  pausado_limite: "pausada",
  em_espera: "pausada",
  erro: "erro",
};

/** `missao`: onde o aluno está na missão aberta do projeto, pelo motor de missões (src/ensino). */
export const situacaoDe = (p: ProjetoResumo | undefined, missao?: Situacao["missao"]): Situacao => ({
  versao: 1,
  tipo: "situacao",
  projeto: p ? nomeParaNuvem(p.nome) : null,
  missao: (p && missao) || null,
  ia: p ? IA[p.status] : "pronta",
});

const CONTINUA = "\n\n[continua no computador]";
/** Só o que o aluno escreveu e o que a IA respondeu. Ferramenta, aviso do sistema e conversa entre IAs não saem. */
export function falaDe(e: EntradaLinha): Fala | undefined {
  const autor = e.tipo === "voce" && e.autor === "voce" ? "aluno" : e.tipo === "claude" && e.autor !== "coordenador" ? "ia" : undefined;
  if (!autor) return undefined;
  const limpo = limparParaNuvem(prepararFala(e.texto), Number.MAX_SAFE_INTEGER);
  const texto = limpo.length > MAXIMO_FALA ? limparParaNuvem(limpo, MAXIMO_FALA - CONTINUA.length) + CONTINUA : limpo;
  return texto ? { versao: 1, tipo: "fala", autor, texto } : undefined;
}

// ---------- Pedido de permissão ----------

export interface PedidoDoPc {
  id: string;
  ferramenta: string;
  resumo: string;
}
/** `turnoDeLonge`: alguma IA do projeto está num turno que nasceu de mensagem do portal. */
export interface Contexto {
  turnoDeLonge?: boolean;
  provedor?: Provedor;
}
/** `deLonge`: o resumo mostra tudo o que será feito. Sem isso, de longe só dá para negar. */
export interface PedidoResumido {
  mensagem: Pedido;
  deLonge: boolean;
}

const NO_PC = " Para autorizar, veja no computador.";
const ESCREVE = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit", "apply_patch"]);
const RODA = new Set(["Bash", "PowerShell", "shell"]);

export function pedidoDe(p: PedidoDoPc, pasta: string, { turnoDeLonge = false, provedor }: Contexto = {}): PedidoResumido {
  // No Antigravity o nome da ferramenta é um título que o agente escreve: "Write" pode ser outra coisa.
  const nome = provedor === "antigravity" ? "" : p.ferramenta;
  const [acao, texto, deLonge] = ESCREVE.has(nome)
    ? (["mudar-arquivo", ...arquivos(p.resumo, pasta)] as const)
    : RODA.has(nome)
      ? (["rodar-comando", ...resumirComando(p.resumo, pasta, turnoDeLonge)] as const)
      : (["outra", outra(nome), false] as const);
  const montar = (t: string): Pedido => ({ versao: 1, tipo: "pedido", pedido: p.id, acao, resumo: t + (deLonge ? "" : NO_PC) });
  // As frases já nascem limpas. Se ainda assim algo se parece com caminho ou código, vai só a frase fixa.
  if (limparParaNuvem(texto, 300) === texto) return { mensagem: montar(texto), deLonge };
  return { mensagem: { versao: 1, tipo: "pedido", pedido: p.id, acao, resumo: `A IA pediu uma autorização.${NO_PC}` }, deLonge: false };
}

const outra = (f: string) => (f === "Read" ? "Ler um arquivo." : f === "WebFetch" ? "Abrir uma página da internet." : f === "WebSearch" ? "Pesquisar na internet." : "Usar outra ferramenta.");

function arquivos(resumo: string, pasta: string): [string, boolean] {
  const lista = resumo.split("\n").map((x) => x.trim()).filter(Boolean);
  // Duas frases do motor do Codex, no lugar da lista: liberar uma pasta inteira, ou arquivos que ele não disse quais são.
  if (/^(?:Escrever em |Alterar arquivos)/.test(resumo) || !lista.length || !lista.every((a) => noProjeto(a, pasta))) return ["Mudar um arquivo protegido ou fora da pasta do projeto.", false];
  const nomes = lista.map((a) => basename(a.replaceAll("\\", "/")));
  if (nomes.length > 3 || !nomes.every((n) => /^[\p{Script=Latin}\d][\p{Script=Latin}\d ._()-]{0,59}$/u.test(n))) return [`Mudar ${nomes.length === 1 ? "um arquivo" : `${nomes.length} arquivos`} do projeto.`, false];
  return [`Mudar ${nomes.length === 1 ? "o arquivo" : "os arquivos"} ${nomes.join(", ")}.`, true];
}
