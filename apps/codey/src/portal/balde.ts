/** Balde de fichas: devolve false quando acabou. */
export function balde(rajada: number, porSegundo: number, agora: () => number = Date.now): () => boolean {
  let fichas = rajada;
  let ultima = agora();
  return () => {
    const t = agora();
    fichas = Math.min(rajada, fichas + (Math.max(0, t - ultima) / 1000) * porSegundo);
    ultima = t;
    if (fichas < 1) return false;
    fichas -= 1;
    return true;
  };
}
