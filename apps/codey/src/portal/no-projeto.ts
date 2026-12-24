import { existsSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";

/** Dentro da pasta do projeto, sem passar por atalho para fora nem por pasta ou arquivo de configuração (".env", ".git"). */
export function noProjeto(caminho: string, pasta: string): boolean {
  // Endereço de rede nem é consultado: só perguntar se existe já fala com o outro servidor.
  if (!caminho || /^[\\/]{2}|[\r\n]/.test(caminho) || /:/.test(caminho.replace(/^[A-Za-z]:(?=[\\/])/, ""))) return false;
  const alvo = resolve(pasta, caminho);
  let existe = alvo;
  while (!existsSync(existe) && dirname(existe) !== existe) existe = dirname(existe);
  try {
    // `native` devolve o nome inteiro: o Windows também abre ".git" pelo apelido curto, "GIT~1".
    const real = resolve(realpathSync.native(existe), relative(existe, alvo));
    const dentro = relative(realpathSync.native(pasta), real);
    return !!dentro && !isAbsolute(dentro) && !dentro.split(/[\\/]/).some((x) => /^\.|~\d|[. ]$/.test(x) || x.toLowerCase() === "node_modules");
  } catch {
    return false;
  }
}
