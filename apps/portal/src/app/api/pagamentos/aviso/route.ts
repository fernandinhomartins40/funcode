import { createHash, timingSafeEqual } from "node:crypto";
import { prisma } from "@funcode/db";
import { conferirPagamento, provedorAtual } from "@/server/compras";
import { erro, lerJson } from "@/server/corpo";

const resumo = (t: string) => createHash("sha256").update(t).digest();

/**
 * Aviso do provedor (webhook). É só uma campainha: diz qual cobrança olhar, e o servidor pergunta ao provedor.
 * Do corpo, só o identificador é usado. Repetido, atrasado ou fora de ordem, o resultado é o mesmo.
 */
export async function POST(req: Request) {
  const provedor = provedorAtual();
  const esperado = process.env.ASAAS_WEBHOOK_TOKEN ?? "";
  if (!provedor || esperado.length < 32) return erro("Não encontrado.", 404);
  // Os resumos têm o mesmo tamanho: a comparação não conta nada sobre o segredo.
  if (!timingSafeEqual(resumo(req.headers.get("asaas-access-token") ?? ""), resumo(esperado))) return erro("Não autorizado.", 401);

  const cobranca = ((await lerJson(req))?.payment ?? null) as { id?: unknown } | null;
  const id = typeof cobranca?.id === "string" ? cobranca.id : null;
  const p = id ? await prisma.payment.findUnique({ where: { gatewayId: id }, select: { id: true } }) : null;
  // Cobrança que não é nossa: responde bem, senão o provedor para de mandar as outras.
  if (!p) return Response.json({ ok: true });
  try {
    await conferirPagamento(prisma, provedor, p.id, { forcar: true });
  } catch (e) {
    console.error("Aviso de pagamento não aplicado:", e instanceof Error ? e.message : "erro");
    return erro("Tente de novo.", 503);
  }
  return Response.json({ ok: true });
}
