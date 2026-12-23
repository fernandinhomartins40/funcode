import { enviarEmail } from "@funcode/auth/email";
import { prisma } from "@funcode/db";
import { enviarPush } from "./push";

/**
 * Grava o aviso e tenta entregar (push e, se pedido, e-mail). Nunca lança: aviso que falha não derruba
 * a ação que o originou. Não é "use server": só código do servidor chama.
 */
export async function notificar(n: {
  userId: string;
  assunto: string;
  titulo: string;
  corpo: string;
  link?: string;
  porEmail?: boolean;
  autorNome?: string;
}): Promise<void> {
  try {
    const registro = await prisma.notification.create({
      data: {
        userId: n.userId,
        assunto: n.assunto,
        titulo: n.titulo,
        corpo: n.corpo,
        link: n.link ?? null,
        autorNome: n.autorNome ?? null,
        canal: n.porEmail ? "EMAIL" : "PLATAFORMA",
        status: n.porEmail ? "PENDENTE" : "REGISTRADA",
      },
      select: { id: true, user: { select: { email: true } } },
    });
    await enviarPush(n.userId, { titulo: n.titulo, corpo: n.corpo, link: n.link, assunto: n.assunto });
    if (n.porEmail) {
      const enviado = await enviarEmail(registro.user.email, n.titulo, n.corpo);
      await prisma.notification.update({
        where: { id: registro.id },
        data: enviado ? { status: "ENVIADA", enviadoEm: new Date() } : { status: "FALHOU", erro: "E-mail não enviado" },
      });
    }
  } catch (e) {
    console.error("Falha ao notificar:", e instanceof Error ? e.message : e);
  }
}
