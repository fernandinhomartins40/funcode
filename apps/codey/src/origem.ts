// Qualquer página aberta no navegador consegue mandar POST para 127.0.0.1 (CSRF) ou apontar o próprio domínio
// para cá (DNS rebinding). Só o painel, na porta dele, e clientes fora do navegador (curl) passam.

const local = (hostname: string) => hostname === "127.0.0.1" || hostname === "localhost";

/** Host deve ser 127.0.0.1 ou localhost na porta do painel. Barra o DNS rebinding. */
export function hostLocal(host: string | undefined, porta: number): boolean {
  if (!host) return false;
  try {
    const u = new URL(`http://${host}`);
    return local(u.hostname) && Number(u.port || 80) === porta;
  } catch {
    return false;
  }
}

/** Origin ausente (curl, app) passa; presente, só a do próprio painel. Barra o CSRF. */
export function origemLocal(origem: string | undefined, porta: number): boolean {
  if (origem === undefined) return true;
  try {
    const u = new URL(origem);
    return u.protocol === "http:" && local(u.hostname) && Number(u.port || 80) === porta;
  } catch {
    return false;
  }
}

/**
 * O navegador conta de onde veio o pedido (Sec-Fetch-Site). Outra página não lê nem dispara nada da API, nem com GET;
 * abrir o painel por um link continua valendo. Quem não é navegador não manda este cabeçalho.
 */
export const deOutroSite = (secFetchSite: string | undefined) => secFetchSite === "cross-site" || secFetchSite === "same-site";

/** A página só roda o que é dela, só fala com o próprio servidor e não aparece dentro de outro site (clique roubado). */
export const cabecalhosDoPainel = (previa?: string) => ({
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self' blob:", // blob: o gravador de voz (AudioWorklet)
    "style-src 'self' 'unsafe-inline'", // posições calculadas pelo React
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' ws://127.0.0.1:* ws://localhost:*",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    // A única moldura é a da prévia, que tem origem própria (src/ensino/previa.ts).
    `frame-src ${previa ?? "'none'"}`,
    "frame-ancestors 'none'",
  ].join("; "),
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
});

/** Pedido que pode agir no painel: Host local e, se vier do navegador, Origin do painel. */
export function pedidoLocal(cabecalhos: { host?: string; origin?: string }, porta: number): boolean {
  return hostLocal(cabecalhos.host, porta) && origemLocal(cabecalhos.origin, porta);
}
