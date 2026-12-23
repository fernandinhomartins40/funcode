// Limite de tentativas em memória: o portal roda em um contêiner só.
// ponytail: com mais de uma cópia do portal, mover a contagem para o banco.
const janelas = new Map<string, { quantas: number; fim: number }>();

/** Conta uma tentativa. Devolve false quando a chave passou do máximo na janela. */
export function permitir(chave: string, maximo: number, janelaMs: number, agora = Date.now()): boolean {
  if (janelas.size > 10_000) {
    for (const [k, v] of janelas) if (v.fim <= agora) janelas.delete(k);
  }
  const atual = janelas.get(chave);
  if (!atual || atual.fim <= agora) {
    janelas.set(chave, { quantas: 1, fim: agora + janelaMs });
    return true;
  }
  atual.quantas += 1;
  return atual.quantas <= maximo;
}

/** Acertou a senha: zera a contagem da chave. */
export const liberar = (chave: string): void => void janelas.delete(chave);

/** IP visto pelo nginx. O `x-real-ip` é sobrescrito por ele; do `x-forwarded-for` vale o último item. */
export function ipDe(cabecalhos: Headers): string {
  return (
    cabecalhos.get("x-real-ip") ??
    cabecalhos.get("x-forwarded-for")?.split(",").at(-1)?.trim() ??
    "local"
  );
}
