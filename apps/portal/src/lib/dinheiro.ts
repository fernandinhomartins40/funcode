const real = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const semCentavos = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

/** 175000 → "R$ 1.750"; 175050 → "R$ 1.750,50". */
export const reais = (centavos: number) => (centavos % 100 ? real : semCentavos).format(centavos / 100);

/** O Asaas fala em reais com duas casas. Valor quebrado, texto ou ausente não vira centavos. */
export function paraCentavos(valor: unknown): number | null {
  if (typeof valor !== "number" || !Number.isFinite(valor)) return null;
  const centavos = Math.round(valor * 100);
  return Math.abs(valor * 100 - centavos) < 1e-6 ? centavos : null;
}
