// O resumo de um comando para autorizar de longe. Ou a frase conta tudo que vai acontecer, ou só se autoriza no PC.
// Quem lê do celular não vê os arquivos: por isso o que o comando puxa por trás (script, pacote, gancho, destino) é lido aqui.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { noProjeto } from "./no-projeto.js";

/** `mostra`: o comando como aparece. `codigo` e `rede`: roda código do projeto, ou baixado agora. */
interface Lido {
  mostra: string;
  codigo?: boolean;
  rede?: string;
}

const ler = (arquivo: string): string | undefined => {
  try {
    return readFileSync(arquivo, "utf8");
  } catch {
    return undefined;
  }
};
const MAXIMO = 160;
const COMUM = /^[A-Za-z0-9 _.,:=@/&-]+$/;

// ---------- npm e parecidos ----------

// ".tgz" e ".tar" o npm lê como arquivo da pasta, não como nome de pacote.
const PACOTE = /^(?!.*\.(?:tgz|tar|gz)(?:@|$))(?:@[a-z0-9][a-z0-9._-]{0,40}\/)?[a-z][a-z0-9._-]{0,40}(?:@[\^~]?\d[\w.]{0,15})?$/;
const SCRIPT = /^[a-z][a-z:-]{0,30}$/;
const OPCAO_DE_INSTALAR = /^(?:-D|-E|--save-dev|--save|--save-exact)$/;
const INSTALA = new Set(["install", "i", "add", "ci", "uninstall", "remove"]);
/** Rodam sozinhos ao instalar. */
const AO_INSTALAR = ["preinstall", "install", "postinstall", "preprepare", "prepare", "postprepare", "prepublish", "preuninstall", "uninstall", "postuninstall", "dependencies"];
/** Versão do registro. Pasta, link, git ou apelido traz outra coisa com o mesmo nome. */
const DO_REGISTRO = /^(?:[\^~]|[<>]=? ?)?\d[\w.+-]*$|^(?:latest|next|\*)$/;
const CONFIG_DO_GERENCIADOR = [".npmrc", ".yarnrc", ".yarnrc.yml", ".pnpmfile.cjs", ".pnpmfile.mjs", "pnpm-workspace.yaml", "bunfig.toml"];
const FERRAMENTAS = new Set("vite vitest tsc next eslint prettier jest mocha webpack rollup parcel astro serve http-server live-server nodemon react-scripts expo playwright".split(" "));

function pacoteDe(pasta: string): { scripts: Record<string, unknown>; dependencias: unknown[] } | undefined {
  try {
    const p = JSON.parse(ler(join(pasta, "package.json")) ?? "");
    const objeto = (x: unknown) => (typeof x === "object" && x !== null ? (x as Record<string, unknown>) : {});
    if (typeof p !== "object" || p === null || p.workspaces || p.overrides || p.resolutions) return undefined;
    return { scripts: objeto(p.scripts), dependencias: ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"].flatMap((k) => Object.values(objeto(p[k]))) };
  } catch {
    return undefined;
  }
}

const arquivoDeCodigo = (x: string, pasta: string) => /^[\w./-]+\.(?:[cm]?[jt]s|py)$/.test(x) && !x.startsWith("-") && !isAbsolute(x) && noProjeto(x, pasta);

/** O que está escrito no package.json, se for só ferramenta conhecida ou arquivo do projeto. */
function script(nome: string, pasta: string): string | undefined {
  const scripts = pacoteDe(pasta)?.scripts;
  if (!scripts || [`pre${nome}`, `post${nome}`].some((x) => Object.hasOwn(scripts, x))) return undefined;
  const texto = Object.hasOwn(scripts, nome) ? scripts[nome] : undefined;
  if (typeof texto !== "string" || texto.length > 100 || !COMUM.test(texto)) return undefined;
  const claro = texto.split(" && ").every((parte) => {
    const [programa, ...resto] = parte.split(" ");
    if (parte.includes("&")) return false;
    return FERRAMENTAS.has(programa) || (programa === "node" && resto.length === 1 && arquivoDeCodigo(resto[0], pasta));
  });
  return claro ? texto : undefined;
}

function gerenciador([programa, sub = "", ...resto]: string[], pasta: string): Lido | undefined {
  const mostra = [programa, sub, ...resto].join(" ").trim();
  if (programa === "npm" && ["-v", "--version", "ls", "outdated"].includes(sub)) return resto.length ? undefined : { mostra };
  // Estes arquivos trocam o terminal dos scripts, o endereço dos pacotes ou o próprio programa.
  if (CONFIG_DO_GERENCIADOR.some((x) => existsSync(join(pasta, x)))) return undefined;
  if (INSTALA.has(sub)) {
    if (!resto.every((x) => OPCAO_DE_INSTALAR.test(x) || PACOTE.test(x))) return undefined;
    const existe = existsSync(join(pasta, "package.json"));
    const p = pacoteDe(pasta);
    if (existe && !p) return undefined;
    // Instalar um traz também todos os que já estão na lista, e roda os scripts de instalação do próprio projeto.
    if (p && (AO_INSTALAR.some((x) => Object.hasOwn(p.scripts, x)) || !p.dependencias.every((v) => typeof v === "string" && DO_REGISTRO.test(v)))) return undefined;
    const n = p?.dependencias.length ?? 0;
    return { mostra, rede: n ? ` (${n} ${n === 1 ? "pacote" : "pacotes"} do package.json)` : "" };
  }
  const nome = sub === "run" ? (resto.length === 1 ? resto[0] : "") : !resto.length && (programa === "npm" ? ["test", "start"] : programa === "bun" ? [] : ["test", "start", "dev", "build"]).includes(sub) ? sub : "";
  const conteudo = SCRIPT.test(nome) ? script(nome, pasta) : undefined;
  return conteudo ? { mostra: `${mostra} (${conteudo})`, codigo: true } : undefined;
}

// ---------- git ----------

const OPCAO_DO_GIT = /^(?:-A|--all|-u|-b|-a|-m|-am|--short|--stat|--oneline|--cached|\.|MENSAGEM|main|master|origin)$/;
const SUBS_DO_GIT = new Set(["status", "diff", "log", "add", "commit", "push", "pull", "fetch", "branch"]);
/** O que uma configuração comum tem. Fora disto pode haver programa que o git chama, ou endereço trocado. */
const CONFIG_COMUM: Record<string, RegExp> = {
  core: /^(?:repositoryformatversion|filemode|bare|logallrefupdates|symlinks|ignorecase|autocrlf|longpaths|precomposeunicode|eol|safecrlf)$/,
  user: /^(?:name|email)$/,
  remote: /^(?:url|fetch|gh-resolved)$/,
  branch: /^(?:remote|merge|rebase|vscode-merge-base)$/,
  pull: /^(?:rebase|ff)$/,
  push: /^(?:default|autosetupremote)$/,
  init: /^defaultbranch$/,
};
const ENDERECO = /^(?:https:\/\/(?:[^@/\s]+@)?|git@|ssh:\/\/git@)([a-z0-9.-]+)[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i;

/** O repositório desta pasta: se tem gancho ligado e para onde envia. Nada quando algo foge do comum. */
function repositorio(pasta: string): { ganchos: boolean; destino?: string } | undefined {
  let raiz = join(pasta, ".git");
  // Cópia isolada: ".git" é um arquivo que aponta para a pasta de verdade.
  const aponta = /^gitdir: (.+?)\s*$/.exec(ler(raiz) ?? "")?.[1];
  if (aponta) {
    const dela = resolve(pasta, aponta);
    raiz = resolve(dela, (ler(join(dela, "commondir")) ?? ".").trim());
  }
  // Sem repositório de verdade em ".git", o git aceitaria a própria pasta do projeto como um.
  if (!existsSync(join(raiz, "HEAD"))) return undefined;
  const enderecos: string[] = [];
  let secao = "";
  for (const linha of (ler(join(raiz, "config")) ?? "").split(/\r?\n/).map((l) => l.trim())) {
    if (!linha || /^[#;]/.test(linha)) continue;
    const titulo = /^\[([a-z]+)(?: "([^"\\]*)")?\]$/i.exec(linha);
    if (titulo) {
      secao = titulo[1].toLowerCase();
      if (!Object.hasOwn(CONFIG_COMUM, secao) || (secao === "remote" && titulo[2] !== "origin")) return undefined;
      continue;
    }
    const [, chave = "", valor = ""] = /^([a-z-]+)\s*=\s*(.*)$/i.exec(linha) ?? [];
    if (!secao || !CONFIG_COMUM[secao].test(chave.toLowerCase()) || valor.endsWith("\\")) return undefined;
    if (secao === "remote" && chave.toLowerCase() === "url") enderecos.push(valor);
    if (secao === "branch" && chave.toLowerCase() === "remote" && valor !== "origin") return undefined;
  }
  const [, servidor, caminho] = (enderecos.length === 1 && ENDERECO.exec(enderecos[0])) || [];
  let ganchos: string[] = [];
  try {
    ganchos = readdirSync(join(raiz, "hooks")).filter((x) => !x.endsWith(".sample"));
  } catch {
    // sem a pasta, sem ganchos
  }
  return { ganchos: ganchos.length > 0, ...(servidor && { destino: `${servidor}/${caminho}` }) };
}

function git([, sub = "", ...resto]: string[], pasta: string): Lido | undefined {
  const mostra = ["git", sub, ...resto].join(" ");
  if (!SUBS_DO_GIT.has(sub) || !resto.every((x) => OPCAO_DO_GIT.test(x))) return undefined;
  const r = repositorio(pasta);
  if (!r) return undefined;
  const fala = ["push", "pull", "fetch"].includes(sub);
  if (fala && !r.destino) return undefined;
  return { mostra: fala ? `${mostra} (${r.destino})` : mostra, codigo: r.ganchos };
}

// ---------- Uma parte do comando ----------

function conhecido(palavras: string[], pasta: string): Lido | undefined {
  const [programa, sub = "", ...resto] = palavras;
  if (["npm", "pnpm", "yarn", "bun"].includes(programa)) return gerenciador(palavras, pasta);
  if (programa === "git") return git(palavras, pasta);
  const mostra = palavras.join(" ");
  if (["node", "python", "python3", "py"].includes(programa) && !resto.length) {
    if (/^(?:-v|--version)$/.test(sub)) return { mostra };
    return arquivoDeCodigo(sub, pasta) ? { mostra, codigo: true } : undefined;
  }
  return ["ls", "pwd", "dir"].includes(programa) && palavras.length === 1 ? { mostra } : undefined;
}

const PROGRAMAS = new Set(["npm", "npx", "pnpm", "yarn", "bun", "node", "git", "python", "python3", "py", "pip", "curl", "rm", "del", "cp", "mv", "mkdir", "ls", "cat", "powershell", "cmd", "bash", "gh", "vercel", "docker", "ffmpeg"]);
// O Codex mostra o programa do terminal em volta do comando. Só vale o do Windows ou o instalado: um "bash" dentro do
// projeto seria um arquivo da IA. O cmd fica de fora porque procura o programa primeiro na pasta do projeto (git.bat).
const TERMINAL = /^"?(?:[A-Za-z]:\\Windows\\System32\\WindowsPowerShell\\v1\.0\\|[A-Za-z]:\\Program Files\\(?:PowerShell\\7|Git\\(?:usr\\)?bin)\\|\/(?:usr\/)?bin\/)?(?:powershell|pwsh|bash|sh)(?:\.exe)?"?\s+(?:-NoProfile\s+)?(?:-lc|-c|-Command)\s+(['"])([^'"\r\n]*)\1$/i;

/** `deLonge`: a frase conta tudo. Código (do projeto ou da internet) só quando o turno começou no próprio PC. */
export function resumirComando(resumo: string, pasta: string, turnoDeLonge: boolean): [string, boolean] {
  let texto = resumo.trim();
  const dentro = TERMINAL.exec(texto);
  if (dentro) texto = dentro[2].trim();
  // A mensagem do commit é texto livre: aparece só que existe uma. O PowerShell aceita as aspas curvas como aspas.
  texto = texto.replace(/\bgit commit -(a?m) (?:"[^"\\`$\r\n\u2018-\u201f]*"|'[^'\r\n\u2018-\u201f]*')/g, "git commit -$1 MENSAGEM");
  // Entrar na própria pasta do projeto não muda nada.
  const entra = /^cd (?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s"'&;|]+)) && /.exec(texto);
  if (entra && resolve(pasta, entra[1] ?? entra[2] ?? entra[3]).toLowerCase() === resolve(pasta).toLowerCase()) texto = texto.slice(entra[0].length);
  const partes = texto.split(/\s*(?:&&|;)\s*/).filter(Boolean).map((x) => x.split(/ +/));
  // Só letra comum: espaço invisível e letra de outro alfabeto parecem o que não são.
  if (partes.length && texto.length <= MAXIMO && /^[\x20-\x7e]+$/.test(texto) && !/[|<>`$(){}*"'%\\]|(?<!&)&(?!&)/.test(texto)) {
    const lidas = partes.map((x) => conhecido(x, pasta));
    if (lidas.every((x) => x !== undefined)) {
      const codigo = lidas.some((x) => x.codigo);
      const rede = lidas.find((x) => x.rede !== undefined)?.rede;
      const frase = `Rodar: ${lidas.map((x) => x.mostra.replace("MENSAGEM", "(mensagem)")).join(" && ")}`;
      const avisos = [rede !== undefined && `Isso baixa e roda código da internet${rede}.`, codigo && "Isso roda o código do projeto."].filter(Boolean).join(" ");
      const inteira = avisos ? `${frase}. ${avisos}` : frase;
      if (inteira.length <= 250) return [inteira, !(turnoDeLonge && avisos)];
    }
  }
  const programa = /^[a-z0-9]+(?=\s|\.exe\s|$)/i.exec(texto)?.[0].toLowerCase() ?? "";
  return [PROGRAMAS.has(programa) ? `Rodar um comando com ${programa}.` : "Rodar um comando.", false];
}

