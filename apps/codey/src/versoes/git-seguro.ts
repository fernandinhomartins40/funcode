// O Git rodado pelo Codey num projeto que pode ter vindo de outra pessoa.
//
// A configuração que mora dentro de um repositório pode mandar o Git rodar programas (ganchos, filtros, fsmonitor,
// sshCommand) ou enviar para outro lugar (insteadOf, proxy). Em vez de caçar cada uma, tudo que lê arquivos, monta versões
// ou usa a internet roda num repositório temporário nosso, de configuração limpa, que só empresta os objetos e a pasta do
// projeto (`limpo`). O repositório de verdade (`dele`) só é usado para ler e mover ramos e gravar o endereço.
//
// Sempre sem terminal, sem pergunta, com o caminho inteiro do git.exe, argumentos em lista e tempo máximo.
import { spawn } from "node:child_process";
import { existsSync, lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { usarGit } from "../git.js";
import { matarArvore } from "../processos.js";
import type { SemVersoes } from "./tipos.js";

/** Uma recusa com frase para o aluno. `dados` vai junto na resposta. */
export class ErroVersao extends Error {
  constructor(public status: number, mensagem: string, public dados: Record<string, unknown> = {}) {
    super(mensagem);
  }
}
export class SemRepositorio extends ErroVersao {
  constructor(public tipo: SemVersoes, mensagem: string) {
    super(409, mensagem);
  }
}

export interface Saida {
  codigo: number;
  saida: Buffer;
  erro: string;
  estourou: boolean;
}
export interface Opcoes {
  entrada?: string | Buffer;
  env?: Record<string, string>;
  limiteMs?: number;
  config?: string[];
}

const MAXIMO_SAIDA = 160 * 1024 * 1024;
const SEM_PROGRAMAS = [
  "core.hooksPath=/dev/null", "core.fsmonitor=false", "core.sshCommand=", "core.gitProxy=", "core.askPass=", "core.editor=true", "core.pager=cat", "core.alternateRefsCommand=",
  "credential.helper=", "commit.gpgSign=false", "tag.gpgSign=false", "push.gpgSign=false", "log.showSignature=false",
  "gc.auto=0", "maintenance.auto=false", "submodule.recurse=false", "push.recurseSubmodules=no", "push.followTags=false", "diff.ignoreSubmodules=all",
  // O LFS guardaria o arquivo dentro do repositório temporário, que some: o conteúdo se perderia.
  "filter.lfs.clean=", "filter.lfs.smudge=", "filter.lfs.process=", "filter.lfs.required=false",
  "protocol.allow=never", "http.followRedirects=false",
  "core.quotePath=false", "core.longpaths=true", "core.safecrlf=false", "core.protectNTFS=true", "color.ui=false", "i18n.commitEncoding=utf-8", "i18n.logOutputEncoding=utf-8",
].flatMap((c) => ["-c", c]);

/** O ambiente do Codey sem nada que mude o Git, menos onde fica a configuração do próprio aluno. */
function ambiente(mais: Record<string, string>): NodeJS.ProcessEnv {
  const fica = /^GIT_CONFIG_(GLOBAL|SYSTEM|NOSYSTEM)$/i;
  const sai = /^(GIT_|GCM_|SSH_ASKPASS|SSLKEYLOGFILE$|VSCODE_GIT|NODE_OPTIONS$|LC_|LANG)/i;
  return {
    ...Object.fromEntries(Object.entries(process.env).filter(([k]) => fica.test(k) || !sai.test(k))),
    GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never", GIT_NO_LAZY_FETCH: "1", GIT_NO_REPLACE_OBJECTS: "1", GIT_LITERAL_PATHSPECS: "1", LC_ALL: "C",
    ...mais,
  };
}

function rodar(exe: string, args: string[], cwd: string, env: Record<string, string>, { entrada, limiteMs = 60_000 }: Opcoes): Promise<Saida> {
  return new Promise((ok, falha) => {
    const p = spawn(exe, args, { cwd, env: ambiente(env), windowsHide: true, stdio: ["pipe", "pipe", "pipe"], detached: process.platform !== "win32" });
    const partes: Buffer[] = [];
    let tamanho = 0;
    let erro = "";
    let estourou = false;
    const acabar = () => {
      estourou = true;
      if (p.pid) void matarArvore(p.pid);
    };
    const relogio = setTimeout(acabar, limiteMs);
    p.stdout.on("data", (b: Buffer) => {
      if ((tamanho += b.length) > MAXIMO_SAIDA) return estourou || acabar();
      partes.push(b);
    });
    p.stderr.on("data", (b: Buffer) => (erro = (erro + b.toString("utf8")).slice(-8000)));
    p.stdin.on("error", () => {}); // o git pode sair antes de ler tudo
    p.on("error", (e) => (clearTimeout(relogio), falha(e)));
    p.on("close", (codigo) => (clearTimeout(relogio), ok({ codigo: estourou ? -1 : (codigo ?? -1), saida: Buffer.concat(partes), erro, estourou })));
    p.stdin.end(entrada ?? "");
  });
}

/** Onde estão as versões desta pasta. Lança `SemRepositorio` quando o Codey não deve mexer. */
export function acharRepositorio(pasta: string): { raiz: string; git?: string } {
  if (!existsSync(pasta)) throw new SemRepositorio("erro", "A pasta do projeto não existe mais. Corrija a pasta em Editar nome e pasta.");
  const raiz = realpathSync.native(pasta);
  const git = join(raiz, ".git");
  const info = lstatSync(git, { throwIfNoEntry: false });
  if (info) {
    // ".git" que é arquivo ou atalho aponta para o repositório de outra pasta; "commondir" e "alternates" também.
    if (!info.isDirectory() || info.isSymbolicLink() || existsSync(join(git, "commondir")) || existsSync(join(git, "objects", "info", "alternates")))
      throw new SemRepositorio("ligado-a-outro", "O Git desta pasta pertence a outra pasta. Para não mexer no projeto errado, o Codey não salva versões aqui.");
    if (existsSync(join(git, "HEAD"))) return { raiz, git };
  }
  for (let d = dirname(raiz); ; d = dirname(d)) {
    if (existsSync(join(d, ".git"))) throw new SemRepositorio("dentro-de-outro", "Esta pasta está dentro de outro projeto que já usa o Git. Mude o projeto para uma pasta só dele e abra de novo.");
    if (dirname(d) === d) break;
  }
  if (info) throw new SemRepositorio("erro", "O Git desta pasta está incompleto. Peça ajuda à IA para conferir a pasta .git.");
  return { raiz };
}

/** Configurações do projeto que dá para respeitar sem risco: só valores simples e conhecidos. */
const CONFIG_ACEITA: Record<string, RegExp> = {
  "core.autocrlf": /^(true|false|input)$/i,
  "core.eol": /^(lf|crlf|native)$/i,
  "core.ignorecase": /^(true|false)$/i,
  "core.filemode": /^(true|false)$/i,
  "core.symlinks": /^(true|false)$/i,
  "user.name": /^[^\x00-\x1f]{1,100}$/,
  "user.email": /^[^\s\x00-\x1f]{1,150}$/,
};

export interface Repo {
  raiz: string;
  /** A pasta .git de verdade; sem ela, o projeto ainda não tem versões. */
  git?: string;
  temporaria: string;
  config: Map<string, string>;
  /** Lança se o Git falhar: para comandos em que falha é erro. */
  limpo(args: string[], op?: Opcoes): Promise<Buffer>;
  limpoCru(args: string[], op?: Opcoes): Promise<Saida>;
  dele(args: string[], op?: Opcoes): Promise<Saida>;
}

export const exeDoGit = (): string => {
  const exe = usarGit();
  if (!exe || !isAbsolute(exe)) throw new SemRepositorio("sem-git", "O Git não está instalado neste computador. Instale pela tela Início e volte aqui.");
  return exe;
};

/**
 * Abre o projeto para uma operação e limpa tudo no fim. Com `gravar`, os objetos novos vão para o repositório dele; sem,
 * ficam no temporário e somem.
 */
export async function comRepositorio<T>(pasta: string, gravar: boolean, usar: (r: Repo) => Promise<T>): Promise<T> {
  const exe = exeDoGit();
  const { raiz, git } = acharRepositorio(pasta);
  const temporaria = realpathSync.native(mkdtempSync(join(tmpdir(), "codey-git-")));
  try {
    const nosso = join(temporaria, ".git");
    const criou = await rodar(exe, [...SEM_PROGRAMAS, "init", "-q", "--template=", "--object-format=sha1", "--ref-format=files", temporaria], temporaria, {}, {});
    if (criou.codigo !== 0) throw new ErroVersao(500, "Não consegui preparar o Git. Confira se há espaço no disco.");
    const config = new Map<string, string>();
    if (git) {
      // --file não segue os includes do projeto nem roda nada.
      const lido = await rodar(exe, ["config", "--file", join(git, "config"), "--no-includes", "--null", "--list"], temporaria, {}, {});
      if (lido.codigo !== 0) throw new SemRepositorio("erro", "Não consegui ler a configuração do Git deste projeto.");
      for (const item of lido.saida.toString("utf8").split("\0")) {
        const i = item.indexOf("\n");
        if (i > 0) config.set(item.slice(0, i), item.slice(i + 1));
      }
      if (config.get("extensions.objectformat")?.toLowerCase() === "sha256") throw new SemRepositorio("erro", "Este projeto usa um formato do Git que o GitHub não aceita.");
      if (!gravar) writeFileSync(join(nosso, "objects", "info", "alternates"), `${join(git, "objects").replaceAll("\\", "/")}\n`);
    }
    const aceitas = Object.entries(CONFIG_ACEITA).flatMap(([k, vale]) => (vale.test(config.get(k) ?? "\0") ? ["-c", `${k}=${config.get(k)}`] : []));
    const limpoCru: Repo["limpoCru"] = (args, op = {}) =>
      rodar(exe, [...SEM_PROGRAMAS, ...aceitas, ...(op.config ?? []).flatMap((c) => ["-c", c]), ...args], raiz, { GIT_DIR: nosso, GIT_WORK_TREE: raiz, ...(gravar && git && { GIT_OBJECT_DIRECTORY: join(git, "objects") }), ...op.env }, op);
    return await usar({
      raiz,
      git,
      temporaria,
      config,
      limpoCru,
      limpo: async (args, op) => {
        const r = await limpoCru(args, op);
        if (r.codigo === 0) return r.saida;
        // A mensagem do Git pode citar caminho ou endereço: o log leva só qual comando falhou.
        console.error(`[versões] git ${args[0]} falhou (${r.estourou ? "tempo" : r.codigo})`);
        if (/Permission denied|unable to (index|open|read) file|Device or resource busy/i.test(r.erro)) throw new ErroVersao(409, "Um arquivo do projeto está aberto em outro programa. Feche e tente de novo. Nada mudou.");
        if (/No space left|unable to write/i.test(r.erro)) throw new ErroVersao(507, "O disco está cheio. Libere espaço e tente de novo. Nada mudou.");
        throw new ErroVersao(500, r.estourou ? "O Git demorou demais. O projeto pode ter arquivos muito grandes. Nada mudou." : "O Git não conseguiu terminar. Nada mudou. Tente de novo.");
      },
      dele: (args, op = {}) => {
        if (!git) throw new Error("sem repositório");
        return rodar(exe, [...SEM_PROGRAMAS, ...args], raiz, { GIT_DIR: git, GIT_WORK_TREE: raiz, ...op.env }, op);
      },
    });
  } finally {
    rmSync(temporaria, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

/** Primeira versão: a pasta vira um repositório, sem modelo nenhum (o do aluno pode trazer ganchos). */
export async function criarRepositorio(pasta: string): Promise<void> {
  const { raiz, git } = acharRepositorio(pasta);
  if (git) return;
  const r = await rodar(exeDoGit(), [...SEM_PROGRAMAS, "init", "-q", "--template=", "--initial-branch=main", raiz], raiz, {}, {});
  if (r.codigo !== 0) throw new ErroVersao(500, "Não consegui começar as versões nesta pasta. Confira se dá para gravar nela.");
}

export const texto = (b: Buffer) => b.toString("utf8").trim();
export const partesNulas = (b: Buffer) => b.toString("utf8").split("\0").filter(Boolean);
export const lerSePuder = (arquivo: string): string | undefined => {
  try {
    return readFileSync(arquivo, "utf8");
  } catch {
    return undefined;
  }
};
