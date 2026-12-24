const CELULAR = 760; // largura da área; igual ao corte do CSS

// Até quatro projetos: os lugares do desenho aprovado, em cima primeiro, para os dois lados ficarem em equilíbrio.
const POUCOS: Record<number, number[]> = { 1: [-1.57], 2: [-2.55, -0.6], 3: [-2.55, -1.57, -0.6], 4: [-3.53, -2.55, -0.6, 0.39] };
const FOLGA = 18; // entre o anel e a legenda
const RODAPE = 10;
const CARTAO_DE_CIMA = 76; // onde acaba o cartão que fica no alto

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

const CABECA_DO_PROJETO = 60; // onde acabam o nome e as abas do projeto
const MEIO_CARTAO = 30; // metade do cartão de uma IA, com folga

/**
 * Lugar do núcleo e das IAs. Sem conversa, o projeto ocupa o centro, como a Central. Com conversa, o núcleo desliza para a
 * esquerda (ou encolhe no topo, em tela estreita) e a conversa flutua no espaço que abriu.
 * `leg` é a altura da legenda e `pe` a da barra de escrever com o que estiver em cima dela: em janela baixa a esfera
 * encolhe e sobe para os cartões ficarem abaixo das abas e a legenda acima da barra. Se nem assim couber, `cabe` é falso.
 */
export const estreita0 = (w: number) => w < 960;

export function lugaresDoProjeto(W: number, H: number, n: number, conversando: boolean, leg = 0, pe = 0, ferramenta = false, cabeca = CABECA_DO_PROJETO) {
  // Prévia, Painel e Código: o projeto precisa do espaço, então a esfera fica pequena, no canto, com as IAs junto.
  if (ferramenta) {
    if (W < 960) {
      const cy = cabeca + 24;
      const pontos = Array.from({ length: n }, (_, i) => ({ x: 130 + i * 124, y: cy }));
      return { cx: 40, cy, r: 17, pontos, inicio: 0, topo: cy + 28, legenda: cy, cabe: true };
    }
    const L = Math.min(Math.max(W * 0.18, 176), 230);
    const r = Math.min(L * 0.24, H * 0.09);
    const cy = cabeca + 20 + r * 1.5;
    const y = cy + r * 1.5 + 44;
    return { cx: L / 2 + 6, cy, r, pontos: Array.from({ length: n }, (_, i) => ({ x: L / 2 + 6, y: y + i * 58 })), inicio: L + 6, topo: 0, legenda: y + (n - 1) * 58 + 40, cabe: true };
  }
  if (W < 960) {
    const r = conversando ? 30 : Math.min(W * 0.2, H * 0.12);
    const cy = conversando ? Math.max(96, cabeca + 36) : Math.max(H * 0.3, cabeca > CABECA_DO_PROJETO ? cabeca + r * 1.5 : 0); // abas em segunda linha: a esfera desce
    const y = cy + r * 1.45 + (conversando ? 34 : 52);
    const passo = Math.min(W / n, 190);
    return { cx: W / 2, cy, r, pontos: Array.from({ length: n }, (_, i) => ({ x: W / 2 + (i - (n - 1) / 2) * passo, y })), inicio: 0, topo: conversando ? y + 22 : 0, legenda: y + 46, cabe: true };
  }
  if (!conversando) {
    const cx = W / 2;
    let r = Math.min(W * 0.12, H * 0.17);
    let cy = H * 0.43;
    const alto = CABECA_DO_PROJETO + MEIO_CARTAO; // o cartão mais alto fica logo abaixo das abas
    const fim = H - pe - leg - RODAPE - FOLGA;
    const menor = Math.min(r, (fim - alto - MEIO_CARTAO) / (1.5 + 1.75)); // 1,5 raio: o anel com as marcas
    const cabe = H <= 0 || menor > 36;
    if (cabe && H > 0) {
      if (cy + r * 1.75 > fim || cy - r * 1.5 < alto + MEIO_CARTAO) r = menor;
      cy = Math.max(alto + MEIO_CARTAO + r * 1.5, Math.min(cy, fim - r * 1.75));
    }
    const angulos = ({ 1: [-1.57], 2: [-2.55, -0.6], 3: [-2.75, -1.57, -0.39] } as Record<number, number[]>)[n] ?? [];
    return { cx, cy, r, pontos: angulos.map((a) => ({ x: cx + Math.cos(a) * r * 3.3, y: Math.max(alto, cy + Math.sin(a) * r * 2.2) })), inicio: 0, topo: 0, legenda: cabe ? cy + r * 1.75 + FOLGA : Math.max(alto + MEIO_CARTAO, fim + FOLGA), cabe };
  }
  const L = Math.min(W * 0.36, 470);
  const cx = 20 + L / 2;
  const r = Math.min(L * 0.2, H * 0.13);
  const cy = H * 0.37;
  const y = cy + r * 1.45 + 66;
  const pontos = n === 1 ? [{ x: cx, y }] : [{ x: cx - L * 0.25, y }, { x: cx + L * 0.25, y }, { x: cx, y: y + 64 }].slice(0, n);
  return { cx, cy, r, pontos, inicio: L + 30, topo: 56, legenda: (pontos.at(-1)?.y ?? y) + 44, cabe: true };
}
