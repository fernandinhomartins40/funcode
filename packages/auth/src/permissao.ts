import type { Papel, SituacaoConta } from "@funcode/db";

const NIVEL: Record<Papel, number> = { ALUNO: 1, INSTRUTOR: 2, ADMIN: 3 };

/** O papel que vale agora. Suspender alguém da equipe tira o papel, sem apagar qual era. */
export const papelAtivo = (u: { papel: Papel; situacao: SituacaoConta }): Papel => (u.situacao === "SUSPENSO" ? "ALUNO" : u.papel);

/** O papel atende ao mínimo exigido? Sem papel, nunca. */
export function temPermissao(papel: Papel | undefined, minimo: Papel): boolean {
  return papel !== undefined && NIVEL[papel] >= NIVEL[minimo];
}

export function inicioDoPapel(papel: Papel | undefined): string {
  if (papel === "ADMIN") return "/admin";
  if (papel === "INSTRUTOR") return "/professor";
  return "/app";
}

/** Só aceita caminho do próprio portal. Endereço de fora, `//site` e `/\site` caem no padrão. */
export function destinoSeguro(proximo: string | null | undefined, padrao = "/entrar/destino"): string {
  if (!proximo || !proximo.startsWith("/") || proximo.startsWith("//") || /[\\\u0000-\u001f]/.test(proximo)) {
    return padrao;
  }
  return proximo;
}
