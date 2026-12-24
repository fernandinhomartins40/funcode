import { auth } from "@funcode/auth";
import { prisma } from "@funcode/db";
import { erro, lerJson } from "@/server/corpo";
import { enderecoDePush } from "@/server/push";

const MAXIMO_DE_APARELHOS = 10;

// O dono da inscrição vem sempre da sessão, nunca do corpo.
export async function POST(req: Request) {
  const sessao = await auth();
  if (!sessao?.user) return erro("Entre na sua conta.", 401);
  const corpo = await lerJson(req);
  const chaves = (corpo?.keys ?? {}) as { p256dh?: unknown; auth?: unknown };
  const endpoint = String(corpo?.endpoint ?? "");
  const dados = {
    userId: sessao.user.id,
    sessaoId: sessao.user.sessaoId,
    p256dh: String(chaves.p256dh ?? "").slice(0, 200),
    auth: String(chaves.auth ?? "").slice(0, 100),
    agente: corpo?.agente ? String(corpo.agente).slice(0, 300) : null,
  };
  if (!enderecoDePush(endpoint) || !dados.p256dh || !dados.auth) return erro("Inscrição incompleta.");
  await prisma.pushSubscription.upsert({ where: { endpoint }, create: { endpoint, ...dados }, update: dados });
  // Os mais antigos saem: cada aviso vira um envio por aparelho.
  const sobra = await prisma.pushSubscription.findMany({ where: { userId: dados.userId, endpoint: { not: endpoint } }, orderBy: { criadoEm: "desc" }, skip: MAXIMO_DE_APARELHOS - 1, select: { id: true } });
  if (sobra.length) await prisma.pushSubscription.deleteMany({ where: { id: { in: sobra.map((s) => s.id) } } });
  return Response.json({ ok: true });
}

/** Alguém acabou de entrar neste navegador: inscrição de outra pessoa sai, a da própria passa para a sessão nova. */
export async function PATCH(req: Request) {
  const sessao = await auth();
  if (!sessao?.user) return erro("Entre na sua conta.", 401);
  const endpoint = String((await lerJson(req))?.endpoint ?? "");
  await prisma.pushSubscription.deleteMany({ where: { endpoint, userId: { not: sessao.user.id } } });
  await prisma.pushSubscription.updateMany({ where: { endpoint, userId: sessao.user.id }, data: { sessaoId: sessao.user.sessaoId } });
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const sessao = await auth();
  if (!sessao?.user) return erro("Entre na sua conta.", 401);
  const corpo = await lerJson(req);
  await prisma.pushSubscription.deleteMany({ where: { endpoint: String(corpo?.endpoint ?? ""), userId: sessao.user.id } });
  return Response.json({ ok: true });
}
