import { AsyncLocalStorage } from "node:async_hooks";
import { prisma } from "@funcode/db";

/**
 * Chamada assinada do Fuse Control: roda como o admin ativo mais antigo, sem sessão de navegador.
 * Só `fuse-admin.ts` abre este contexto, depois de conferir a assinatura. Ele vale apenas para aquela chamada.
 */
type Ator = { id: string; nome: string; name: string; email: string; papel: "ADMIN"; situacao: "ATIVO"; sessaoId: string; precisaTrocarSenha: false };
const contexto = new AsyncLocalStorage<Ator>();

export const atorDoPainel = () => contexto.getStore();

/** Nulo quando não há admin ativo. */
export async function comoPainel<T>(fazer: () => Promise<T>): Promise<{ valor: T } | null> {
  const u = await prisma.user.findFirst({ where: { papel: "ADMIN", situacao: "ATIVO" }, orderBy: [{ criadoEm: "asc" }, { id: "asc" }], select: { id: true, nome: true, email: true } });
  if (!u) return null;
  return { valor: await contexto.run({ ...u, name: u.nome, papel: "ADMIN", situacao: "ATIVO", sessaoId: "", precisaTrocarSenha: false }, fazer) };
}
