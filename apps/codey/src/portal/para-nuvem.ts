// O que sai do PC para a tela remota: a situação, a conversa e um resumo do pedido de permissão.
// Caminho, conteúdo de arquivo, saída de comando e credencial ficam aqui.
import { existsSync, realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, relative, resolve } from "node:path";
import { limparParaNuvem, MAXIMO_FALA, nomeProjeto, type MensagemDoCodey } from "../contratos/index.js";
import { ocultarSegredos } from "../sessoes.js";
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

/** A missão entra quando o motor de missões existir (E1): hoje o Codey só tem a de exemplo, que não conta. */
export const situacaoDe = (p: ProjetoResumo | undefined): Situacao => ({
  versao: 1,
  tipo: "situacao",
  projeto: p ? nomeParaNuvem(p.nome) : null,
  missao: null,
  ia: p ? IA[p.status] : "pronta",
});

const CONTINUA = "\n\n[continua no computador]";
/** Só o que o aluno escreveu e o que a IA respondeu. Ferramenta, aviso do sistema e conversa entre IAs não saem. */
export function falaDe(e: EntradaLinha): Fala | undefined {
  const autor = e.tipo === "voce" && e.autor === "voce" ? "aluno" : e.tipo === "claude" && e.autor !== "coordenador" ? "ia" : undefined;
  if (!autor) return undefined;
  const limpo = limparParaNuvem(ocultarSegredos(e.texto), Number.MAX_SAFE_INTEGER);
  const texto = limpo.length > MAXIMO_FALA ? limparParaNuvem(limpo, MAXIMO_FALA - CONTINUA.length) + CONTINUA : limpo;
  return texto ? { versao: 1, tipo: "fala", autor, texto } : undefined;
}

// ---------- Pedido de permissão ----------

export interface PedidoDoPc {
  id: string;
  ferramenta: string;
  resumo: string;
}
/** `deLonge`: o resumo mostra tudo o que será feito. Sem isso, de longe só dá para negar. */
export interface PedidoResumido {
  mensagem: Pedido;
  deLonge: boolean;
}

const NO_PC = " Para autorizar, veja no computador.";
const ESCREVE = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit", "apply_patch"]);
const RODA = new Set(["Bash", "PowerShell", "shell"]);

export function pedidoDe(p: PedidoDoPc, pasta: string): PedidoResumido {
  const [acao, texto, deLonge] = ESCREVE.has(p.ferramenta)
    ? (["mudar-arquivo", ...arquivos(p.resumo, pasta)] as const)
    : RODA.has(p.ferramenta)
      ? (["rodar-comando", ...comando(p.resumo, pasta)] as const)
      : (["outra", outra(p.ferramenta), false] as const);
  const montar = (t: string): Pedido => ({ versao: 1, tipo: "pedido", pedido: p.id, acao, resumo: t + (deLonge ? "" : NO_PC) });
  // As frases já nascem limpas. Se ainda assim algo se parece com caminho ou código, vai só a frase fixa.
  if (limparParaNuvem(texto, 200) === texto) return { mensagem: montar(texto), deLonge };
  return { mensagem: { versao: 1, tipo: "pedido", pedido: p.id, acao, resumo: `A IA pediu uma autorização.${NO_PC}` }, deLonge: false };
}

const outra = (f: string) => (f === "Read" ? "Ler um arquivo." : f === "WebFetch" ? "Abrir uma página da internet." : f === "WebSearch" ? "Pesquisar na internet." : "Usar outra ferramenta.");

/** Dentro da pasta do projeto, sem passar por atalho para fora nem por pasta ou arquivo de configuração (".env", ".git"). */
function noProjeto(caminho: string, pasta: string): boolean {
  // Endereço de rede nem é consultado: só perguntar se existe já fala com o outro servidor.
  if (!caminho || /^[\\/]{2}|[\r\n]/.test(caminho) || /:/.test(caminho.replace(/^[A-Za-z]:(?=[\\/])/, ""))) return false;
  const alvo = resolve(pasta, caminho);
  let existe = alvo;
  while (!existsSync(existe) && dirname(existe) !== existe) existe = dirname(existe);
  try {
    const real = resolve(realpathSync(existe), relative(existe, alvo));
    const dentro = relative(realpathSync(pasta), real);
    return !!dentro && !isAbsolute(dentro) && !dentro.split(/[\\/]/).some((x) => x.startsWith(".") || x.toLowerCase() === "node_modules");
  } catch {
    return false;
  }
}

function arquivos(resumo: string, pasta: string): [string, boolean] {
  const lista = resumo.split("\n").map((x) => x.trim()).filter(Boolean);
  if (!lista.length || !lista.every((a) => noProjeto(a, pasta))) return ["Mudar um arquivo protegido ou fora da pasta do projeto.", false];
  const nomes = lista.map((a) => basename(a.replaceAll("\\", "/")));
  if (nomes.length > 3 || !nomes.every((n) => /^[\p{L}\p{N}][\p{L}\p{N} ._()-]{0,59}$/u.test(n))) return [`Mudar ${nomes.length === 1 ? "um arquivo" : `${nomes.length} arquivos`} do projeto.`, false];
  return [`Mudar ${nomes.length === 1 ? "o arquivo" : "os arquivos"} ${nomes.join(", ")}.`, true];
}

// Um comando só aparece inteiro quando cada palavra dele é conhecida. Valor solto pode ser senha, chave ou conteúdo.
const PACOTE = /^(?:@[a-z0-9][a-z0-9._-]{0,40}\/)?[a-z][a-z0-9._-]{0,40}(?:@[\^~]?\d[\w.]{0,15})?$/;
const SCRIPT = /^[a-z][a-z:-]{0,30}$/;
const OPCOES: Record<string, RegExp> = {
  instalar: /^(?:-D|-E|--save-dev|--save|--save-exact)$/,
  git: /^(?:-A|--all|-u|-b|-a|-m|-am|--short|--stat|--oneline|--cached|\.|MENSAGEM|main|master|origin)$/,
};
const INSTALA = new Set(["install", "i", "add", "ci", "uninstall", "remove"]);
const PROGRAMAS = new Set(["npm", "npx", "pnpm", "yarn", "bun", "node", "git", "python", "python3", "py", "pip", "curl", "rm", "del", "cp", "mv", "mkdir", "ls", "cat", "powershell", "cmd", "bash", "gh", "vercel", "docker", "ffmpeg"]);

function conhecido(palavras: string[], pasta: string): boolean {
  const [programa, sub = "", ...resto] = palavras;
  if (["npm", "pnpm", "yarn", "bun"].includes(programa)) {
    if (INSTALA.has(sub)) return resto.every((x) => OPCOES.instalar.test(x) || PACOTE.test(x));
    if (sub === "run") return resto.length === 1 && SCRIPT.test(resto[0]);
    return ["test", "start", "build", "dev", "-v", "--version", "ls", "outdated"].includes(sub) && !resto.length;
  }
  if (programa === "git") return ["status", "diff", "log", "add", "commit", "init", "push", "pull", "fetch", "branch"].includes(sub) && resto.every((x) => OPCOES.git.test(x));
  if (programa === "node" || programa === "python" || programa === "python3" || programa === "py") {
    if (/^(?:-v|--version)$/.test(sub)) return !resto.length;
    return !resto.length && /^[\w./-]+\.(?:[cm]?[jt]s|py)$/.test(sub) && !isAbsolute(sub) && noProjeto(sub, pasta);
  }
  return ["ls", "pwd", "dir"].includes(programa) && palavras.length === 1;
}

function comando(resumo: string, pasta: string): [string, boolean] {
  let texto = resumo.trim();
  // O Codex mostra o programa do terminal em volta do comando.
  const dentro = /^"?(?:[^"\r\n]*[\\/])?(?:powershell|pwsh|bash|sh|cmd)(?:\.exe)?"?\s+(?:-NoProfile\s+)?(?:-lc|-c|-Command|\/c)\s+(['"])([^'"\r\n]*)\1$/i.exec(texto);
  if (dentro) texto = dentro[2].trim();
  // A mensagem do commit é texto livre: aparece só que existe uma.
  texto = texto.replace(/\bgit commit -(a?m) (?:"[^"\\`$\r\n]*"|'[^'\r\n]*')/g, "git commit -$1 MENSAGEM");
  // Entrar na própria pasta do projeto não muda nada.
  const entra = /^cd (?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s"'&;|]+)) && /.exec(texto);
  if (entra && resolve(pasta, entra[1] ?? entra[2] ?? entra[3]).toLowerCase() === resolve(pasta).toLowerCase()) texto = texto.slice(entra[0].length);
  const partes = texto.split(/\s*(?:&&|;)\s*/).filter(Boolean).map((x) => x.split(/ +/));
  if (partes.length && texto.length <= 160 && !/[\r\n\t|<>`$(){}*"'%\\]|(?<!&)&(?!&)/.test(texto) && partes.every((x) => conhecido(x, pasta))) {
    return [`Rodar: ${partes.map((x) => x.join(" ").replace("MENSAGEM", "(mensagem)")).join(" && ")}`, true];
  }
  const programa = /^[a-z0-9]+(?=\s|\.exe\s|$)/i.exec(texto)?.[0].toLowerCase() ?? "";
  return [PROGRAMAS.has(programa) ? `Rodar um comando com ${programa}.` : "Rodar um comando.", false];
}
