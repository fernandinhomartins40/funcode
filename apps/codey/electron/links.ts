/** O que o Codey aceita abrir no navegador: só https. Nada de http, file: ou protocolo de outro programa. */
export function linkSeguro(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}
