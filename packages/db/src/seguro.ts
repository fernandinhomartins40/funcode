/**
 * No Prisma, `undefined` num filtro é o mesmo que não filtrar: `{ where: { userId: undefined } }` traz a linha de
 * qualquer pessoa. Aqui isso vira erro para todo o portal, sem depender de cada rota lembrar.
 * Filtro opcional se escreve sem a chave: `...(termo && { nome: termo })`.
 */
const FILTROS = new Set(["where", "cursor", "having", "connect", "disconnect", "delete", "deleteMany"]);

const comum = (x: unknown): x is Record<string, unknown> => {
  if (typeof x !== "object" || x === null) return false;
  const p = Object.getPrototypeOf(x);
  return p === Object.prototype || p === null;
};

/** Caminho do primeiro `undefined` dentro de um filtro, em qualquer profundidade. */
export function filtroVazio(x: unknown, dentro = false, caminho = ""): string | undefined {
  if (dentro && x === undefined) return caminho;
  if (Array.isArray(x)) {
    for (const [i, v] of x.entries()) {
      const achou = filtroVazio(v, dentro, `${caminho}[${i}]`);
      if (achou) return achou;
    }
  } else if (comum(x)) {
    for (const [k, v] of Object.entries(x)) {
      const achou = filtroVazio(v, dentro || FILTROS.has(k), caminho ? `${caminho}.${k}` : k);
      if (achou) return achou;
    }
  }
  return undefined;
}

export function conferirFiltros(modelo: string | undefined, operacao: string, args: unknown): void {
  const vazio = filtroVazio(args);
  if (vazio) throw new Error(`Filtro sem valor em ${modelo ?? "consulta"}.${operacao}: ${vazio}`);
}
