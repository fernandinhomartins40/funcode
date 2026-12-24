import { prisma } from "@funcode/db";

export const dynamic = "force-dynamic";

/** Aberta na internet: só diz se está de pé. O motivo da falha fica no log do servidor. */
export async function GET() {
  let relogio: NodeJS.Timeout | undefined;
  // Consulta a uma tabela de verdade: banco vazio ou sem migração também conta como fora do ar.
  const banco = prisma.user.findFirst({ select: { id: true } }).then(() => true, () => false);
  // Banco travado não pode prender a resposta.
  const demora = new Promise<false>((fim) => (relogio = setTimeout(() => fim(false), 3000)));
  const ok = await Promise.race([banco, demora]);
  clearTimeout(relogio);
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
