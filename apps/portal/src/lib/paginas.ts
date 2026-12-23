export const POR_PAGINA = 25;

/** Qual página mostrar, sempre dentro do que existe, e de onde a consulta começa. */
export function paginar(pedida: string | undefined, total: number, porPagina = POR_PAGINA) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const pagina = Math.min(paginas, Math.max(1, Math.floor(Number(pedida)) || 1));
  const pular = (pagina - 1) * porPagina;
  return { pagina, paginas, pular, de: total ? pular + 1 : 0, ate: Math.min(total, pular + porPagina) };
}
