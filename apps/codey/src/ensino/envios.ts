// Os envios (push) deste projeto que já chegaram ao GitHub, lidos do registro que o próprio Git guarda na pasta.
// Não usa internet, senha nem a configuração do aluno. Salvar pela tela (src/versoes) manda o mesmo sinal, com o mesmo commit.
import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { usarGit } from "../git.js";

const NO_GITHUB = /^(?:https:\/\/(?:[^/@]*@)?github\.com\/|ssh:\/\/git@github\.com[:/]|git@github\.com:)/i;
/** "antes depois Nome <email> hora fuso<tab>update by push": só o que saiu daqui conta, não o que foi baixado. */
const ENVIO = /^[0-9a-f]{40,64} ([0-9a-f]{40,64}) [^\t]*\tupdate by push/;

function enderecoDe(pasta: string, remoto: string): Promise<string> {
  const git = usarGit();
  if (!git || remoto.startsWith("-")) return Promise.resolve("");
  // O endereço pode ter senha: é só comparado, nunca guardado nem escrito no log.
  return new Promise((ok) => execFile(git, ["config", "--get", `remote.${remoto}.url`], { cwd: pasta, windowsHide: true, timeout: 10_000 }, (e, saida) => ok(e ? "" : String(saida).trim())));
}

/** Commits enviados ao GitHub, do mais antigo ao mais novo, sem repetir e sem os que já se conhece. */
export async function enviosAoGithub(pasta: string, conhecidos: readonly string[] = []): Promise<string[]> {
  const base = join(pasta, ".git", "logs", "refs", "remotes");
  const achados: { quando: number; commit: string }[] = [];
  for (const remoto of await readdir(base).catch(() => [])) {
    const linhas: string[] = [];
    for (const x of await readdir(join(base, remoto), { withFileTypes: true, recursive: true }).catch(() => []))
      if (x.isFile()) linhas.push(...(await readFile(join(x.parentPath, x.name), "utf8").catch(() => "")).split("\n"));
    const envios = linhas.flatMap((l) => {
      const commit = ENVIO.exec(l)?.[1];
      return commit && !/^0+$/.test(commit) && !conhecidos.includes(commit) ? [{ commit, quando: Number(/> (\d+) [+-]\d{4}\t/.exec(l)?.[1] ?? 0) }] : [];
    });
    if (envios.length && NO_GITHUB.test(await enderecoDe(pasta, remoto))) achados.push(...envios);
  }
  return [...new Set(achados.sort((a, b) => a.quando - b.quando).map((x) => x.commit))];
}
