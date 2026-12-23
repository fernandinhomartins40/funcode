import { auth } from "@funcode/auth";
import { prisma } from "@funcode/db";
import { erro, lerJson } from "@/server/corpo";

// O dono da inscrição vem sempre da sessão, nunca do corpo.
export async function POST(req: Request) {
  const sessao = await auth();
  if (!sessao?.user) return erro("Entre na sua conta.", 401);
  const corpo = await lerJson(req);
  const chaves = (corpo?.keys ?? {}) as { p256dh?: unknown; auth?: unknown };
  const endpoint = String(corpo?.endpoint ?? "");
  const dados = {
    userId: sessao.user.id,
    p256dh: String(chaves.p256dh ?? "").slice(0, 200),
    auth: String(chaves.auth ?? "").slice(0, 100),
    agente: corpo?.agente ? String(corpo.agente).slice(0, 300) : null,
  };
  // Só https: o servidor faz um POST para este endereço.
  if (!/^https:\/\/[^\s]{1,1000}$/.test(endpoint) || !dados.p256dh || !dados.auth) return erro("Inscrição incompleta.");
  await prisma.pushSubscription.upsert({ where: { endpoint }, create: { endpoint, ...dados }, update: dados });
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const sessao = await auth();
  if (!sessao?.user) return erro("Entre na sua conta.", 401);
  const corpo = await lerJson(req);
  await prisma.pushSubscription.deleteMany({ where: { endpoint: String(corpo?.endpoint ?? ""), userId: sessao.user.id } });
  return Response.json({ ok: true });
}
