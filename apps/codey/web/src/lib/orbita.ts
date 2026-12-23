const CELULAR = 760; // largura da área; igual ao corte do CSS

// Até quatro projetos: os lugares do desenho aprovado, em cima primeiro, para os dois lados ficarem em equilíbrio.
const POUCOS: Record<number, number[]> = { 1: [-1.57], 2: [-2.55, -0.6], 3: [-2.55, -1.57, -0.6], 4: [-3.53, -2.55, -0.6, 0.39] };
const FOLGA = 18; // entre o anel e a legenda
const RODAPE = 10;
const CARTAO_DE_CIMA = 66; // onde acaba o cartão que fica no alto

/**
 * Lugar do núcleo e de cada projeto. Computador: elipse em volta do anel, da esquerda embaixo à direita embaixo
 * passando por cima (a legenda fica livre). Celular: duas colunas embaixo do núcleo, o último no meio se sobrar.
 * `leg` é a altura da legenda: quando ela cresce (um pedido, a explicação dele), a esfera encolhe e sobe. Se nem assim
 * couber, `cabe` é falso e a esfera sai: texto nunca fica por cima dela.
 */
export function posicoes(W: number, H: number, n: number, leg = 0) {
  const celular = W < CELULAR;
  const cx = W / 2;
  let cy = celular ? H * 0.2 : H * 0.43;
  let r = celular ? Math.min(W * 0.2, H * 0.1) : Math.min(W * 0.12, H * 0.17);
  const ox = Math.min(W * 0.37, r * 3.6);
  let cabe = true;
  if (!celular && H > 0) {
    // Entre o cartão de cima e a legenda: o anel tem 1,5 raio para cima e a folga conta 1,75 para baixo.
    const fim = H - leg - RODAPE - FOLGA;
    const menor = Math.min(r, (fim - CARTAO_DE_CIMA) / 3.25);
    cabe = menor > 36;
    if (cabe && cy + r * 1.75 > fim) (r = menor), (cy = fim - r * 1.75);
  }
  const oy = Math.min(H * 0.36, r * 2.2);
  const base = cy + r * 1.75;
  const pontos = Array.from({ length: n }, (_, i) => {
    if (celular) return { x: i === n - 1 && n % 2 ? cx : cx + (i % 2 ? 1 : -1) * W * 0.24, y: base + 34 + Math.floor(i / 2) * 58 };
    const a = POUCOS[n]?.[i] ?? -3.53 + (i * 3.92) / (n - 1);
    return { x: cx + Math.cos(a) * ox, y: Math.max(34, cy + Math.sin(a) * oy) };
  });
  const legenda = celular ? base + 34 + (Math.ceil(n / 2) - 1) * 58 + 42 : base + FOLGA;
  return { celular, cx, cy, r, base, pontos, cabe, legenda: Math.max(0, Math.min(legenda, H - leg - RODAPE)) };
}
