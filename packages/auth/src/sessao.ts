/** Só vale a sessão que diz de quem é e qual é: id vazio ou ausente é o mesmo que não ter entrado. */
export function sessaoValida(s: unknown): boolean {
  const u = (s as { user?: { id?: unknown; sessaoId?: unknown } } | null | undefined)?.user;
  return typeof u?.id === "string" && u.id !== "" && typeof u.sessaoId === "string" && u.sessaoId !== "";
}
