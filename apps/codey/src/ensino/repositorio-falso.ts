// Só para testes: um projeto com o Git ligado a um endereço do GitHub que, neste computador, leva a uma pasta.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export function repositorio(pasta: string, url: string, destino: string): (...a: string[]) => string {
  const git = (...a: string[]) => execFileSync("git", a, { cwd: pasta, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim();
  execFileSync("git", ["init", "--bare", "-q", destino], { windowsHide: true });
  git("init", "-q", "-b", "main");
  git("config", "user.name", "Aluno");
  git("config", "user.email", "aluno@exemplo.com");
  git("config", `url.${pathToFileURL(destino).href}.insteadOf`, url);
  git("remote", "add", "origin", url);
  return git;
}
