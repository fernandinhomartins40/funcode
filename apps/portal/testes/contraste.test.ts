import { describe, expect, test } from "vitest";
import { cores as c } from "../tailwind.config";

// Contraste WCAG 2.1 das combinações usadas nas telas: 4,5 para texto, 3 para borda de controle e foco.
const luz = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
export const contraste = (a: string, b: string) => {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
  return (x! + 0.05) / (y! + 0.05);
};

const branco = "#ffffff";
const texto: [string, string, string][] = [
  ...[c.noite, c.chao, c.painel, c.alto].flatMap((fundo) =>
    [c.texto, c.suave, c.fraco, c.lilas, c.perigo, c.alerta, c.lima].map((cor): [string, string, string] => [`${cor} em ${fundo}`, cor, fundo]),
  ),
  ["botão lima", c.noite, c.lima],
  ["botão lima sob o cursor", c.noite, c["lima-claro"]],
  ["branco no roxo", branco, c.roxo],
  ["texto de apoio no destaque roxo", "#efeaff", c.roxo],
  ["chamada: falta e botão destrutivo", c.noite, c.perigo],
  ["chamada: justificada", c.noite, c.alerta],
];
const controles: [string, string, string][] = [
  ["borda de campo", c.contorno, c.chao],
  ["borda de campo no painel", c.contorno, c.painel],
  ["borda de botão secundário", c.contorno, c.noite],
  ["foco no fundo", c.lima, c.noite],
  ["foco no painel", c.lima, c.painel],
  ["barra de progresso", c.lima, c.chao],
  ["marca de caixa", c.lima, c.painel],
];

describe("contraste AA", () => {
  test.each(texto)("texto: %s", (_, a, b) => expect(contraste(a, b)).toBeGreaterThanOrEqual(4.5));
  test.each(controles)("controle: %s", (_, a, b) => expect(contraste(a, b)).toBeGreaterThanOrEqual(3));
});
