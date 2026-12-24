import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@funcode/db";
import { enviarEmail } from "./email";
import { gerarHashSenha } from "./senha";
import { senhaNova } from "./validacao";

/**
 * Recuperação de senha. O token vai em claro só no e-mail; no banco fica o SHA-256.
 * Cada token vale uma vez, por uma hora, e usar um derruba os outros e as sessões.
 */
const VALIDADE_MIN = 60;

export const resumo = (token: string): string => createHash("sha256").update(token).digest("hex");

/** Junta à gravação de uma senha nova: um link pedido antes dela não pode trocá-la depois. */
export const anularLinksDeSenha = () => ({ tokensSenha: { updateMany: { where: { usadoEm: null }, data: { usadoEm: new Date() } } } });

export async function pedirRecuperacao(
  email: string,
  origem: { baseUrl: string; ip?: string; userAgent?: string | null },
): Promise<void> {
  await prisma.passwordResetToken.deleteMany({ where: { expiraEm: { lt: new Date(Date.now() - 86_400_000) } } });
  const usuario = await prisma.user.findUnique({
    where: { email: email.toLowerCase().trim() },
    select: { id: true, nome: true, email: true },
  });
  if (!usuario) return;

  const token = randomBytes(32).toString("hex");
  await prisma.$transaction([
    prisma.passwordResetToken.updateMany({ where: { userId: usuario.id, usadoEm: null }, data: { usadoEm: new Date() } }),
    prisma.passwordResetToken.create({
      data: {
        userId: usuario.id,
        tokenHash: resumo(token),
        expiraEm: new Date(Date.now() + VALIDADE_MIN * 60_000),
        ip: origem.ip ?? null,
        userAgent: origem.userAgent ?? null,
      },
    }),
  ]);

  const link = `${origem.baseUrl.replace(/\/$/, "")}/redefinir-senha/${token}`;
  await enviarEmail(
    usuario.email,
    "Fun Code: criar uma senha nova",
    `Olá, ${usuario.nome.split(" ")[0]}.\n\nPara criar uma senha nova, abra o endereço abaixo em até ${VALIDADE_MIN} minutos:\n${link}\n\nSe não foi você, ignore esta mensagem.`,
  );
}

export async function conferirToken(token: string): Promise<string | null> {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const linha = await prisma.passwordResetToken.findUnique({ where: { tokenHash: resumo(token) } });
  return linha && !linha.usadoEm && linha.expiraEm.getTime() > Date.now() ? linha.userId : null;
}

export async function redefinirSenha(token: string, senha: string): Promise<{ ok: true } | { ok: false; erro: string }> {
  const validada = senhaNova.safeParse(senha);
  if (!validada.success) return { ok: false, erro: validada.error.issues[0]!.message };
  const invalido = { ok: false as const, erro: "Este link não vale mais. Peça um novo." };
  const userId = await conferirToken(token);
  if (!userId) return invalido;

  const senhaHash = await gerarHashSenha(validada.data);
  return prisma.$transaction(async (tx) => {
    // Marcar primeiro: dois envios do mesmo link ao mesmo tempo não passam os dois.
    const { count } = await tx.passwordResetToken.updateMany({
      where: { tokenHash: resumo(token), usadoEm: null },
      data: { usadoEm: new Date() },
    });
    if (count !== 1) return invalido;
    await tx.user.update({ where: { id: userId }, data: { senhaHash, precisaTrocarSenha: false } });
    await tx.passwordResetToken.updateMany({ where: { userId, usadoEm: null }, data: { usadoEm: new Date() } });
    await tx.session.deleteMany({ where: { userId } });
    return { ok: true as const };
  });
}
