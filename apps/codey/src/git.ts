// O Git no computador do aluno: achar (mesmo recém-instalado, com o PATH antigo), dizer quem assina as versões e preparar
// os repositórios do Codey. Nunca escreve na configuração global nem instala nada.
import { execFile } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";

export interface Quem {
  nome?: string;
  email?: string;
}

/** git.exe no PATH; senão onde o instalador oficial costuma pôr. */
export function acharGit(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const noPath = (env.PATH ?? env.Path ?? "").split(delimiter).filter(Boolean).map((d) => d.replace(/"/g, ""));
  const padrao = [env.ProgramW6432, env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA && join(env.LOCALAPPDATA, "Programs")]
    .filter((d): d is string => !!d)
    .map((d) => join(d, "Git", "cmd"));
  for (const dir of [...noPath, ...padrao]) {
    const exe = join(dir, process.platform === "win32" ? "git.exe" : "git");
    if (existsSync(exe)) return exe;
  }
  return undefined;
}

/** Instalado com o Codey aberto, o Git ainda não está no PATH deste processo: entra agora, para o app e para as IAs. */
export function usarGit(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const exe = acharGit(env);
  if (!exe) return undefined;
  const chave = env.PATH === undefined && env.Path !== undefined ? "Path" : "PATH";
  const lista = (env[chave] ?? "").split(delimiter).filter(Boolean);
  if (!lista.some((d) => d.replace(/"/g, "").toLowerCase() === dirname(exe).toLowerCase())) env[chave] = [dirname(exe), ...lista].join(delimiter);
  return exe;
}

function rodar(exe: string, args: string[], cwd?: string): Promise<{ codigo: number; saida: string }> {
  return new Promise((ok) =>
    execFile(exe, args, { cwd, windowsHide: true, timeout: 30_000 }, (e, saida) => ok({ codigo: e ? (typeof e.code === "number" ? e.code : 1) : 0, saida: String(saida).trim() })),
  );
}

export interface EstadoGit {
  instalado: boolean;
  versao?: string;
  global: Quem; // o que já está na configuração do aluno (só leitura)
}

export async function conferirGit(): Promise<EstadoGit> {
  const exe = usarGit();
  if (!exe) return { instalado: false, global: {} };
  const v = await rodar(exe, ["--version"]);
  if (v.codigo !== 0) return { instalado: false, global: {} };
  const ler = async (k: string) => (await rodar(exe, ["config", "--global", "--get", k])).saida || undefined;
  return { instalado: true, versao: v.saida.replace(/^git version\s*/, ""), global: { nome: await ler("user.name"), email: await ler("user.email") } };
}

/**
 * Prepara a pasta de um projeto do Codey. criar: pasta que o próprio Codey criou, vira um repositório se ainda não for.
 * Nome e e-mail vão só na configuração deste repositório, e só quando o Git do aluno não tem os dele.
 */
export async function prepararRepositorio(pasta: string, quem: Quem, criar: boolean): Promise<void> {
  const exe = usarGit();
  if (!exe || !existsSync(pasta)) return;
  let dentro = (await rodar(exe, ["rev-parse", "--is-inside-work-tree"], pasta)).codigo === 0;
  if (!dentro && criar) dentro = (await rodar(exe, ["init", "--initial-branch=main"], pasta)).codigo === 0;
  if (!dentro) return;
  for (const [chave, valor] of [["user.name", quem.nome], ["user.email", quem.email]] as const) {
    if (!valor) continue;
    if ((await rodar(exe, ["config", "--get", chave], pasta)).codigo !== 0) await rodar(exe, ["config", "--local", chave, valor], pasta);
  }
}

/** Pasta recém-criada: sem nada dentro (só o que o Codey põe). */
export const pastaVazia = (pasta: string) => {
  try {
    return readdirSync(pasta).every((n) => n === ".codey");
  } catch {
    return false;
  }
};
