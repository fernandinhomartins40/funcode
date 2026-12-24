import { ipDe, permitir } from "@funcode/auth/limite";
import { gerarHashSenha } from "@funcode/auth/senha";
import { cadastro } from "@funcode/auth/validacao";
import { prisma } from "@funcode/db";
import { cadastroAberto } from "@/server/configuracao";
import { erro, lerJson } from "@/server/corpo";

/** Cria uma conta de aluno. Conta nova não abre curso nenhum: o acesso vem da matrícula. */
export async function POST(req: Request) {
  if (!cadastroAberto()) return erro("As inscrições ainda não abriram.", 403);
  if (!permitir(`cadastro:${ipDe(req.headers)}`, 30, 60 * 60_000)) return erro("Muitas tentativas. Aguarde um pouco.", 429);
  const corpo = await lerJson(req);
  if (!corpo) return erro("Requisição inválida.");
  const validado = cadastro.safeParse(corpo);
  if (!validado.success) return erro(validado.error.issues[0]!.message);
  const { nome, email, telefone, senha } = validado.data;

  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    return erro("Já existe uma conta com este e-mail.", 409);
  }
  try {
    await prisma.user.create({
      data: { nome, email, telefone: telefone || null, senhaHash: await gerarHashSenha(senha), maioridadeConfirmadaEm: new Date() },
    });
  } catch (e) {
    // Dois pedidos ao mesmo tempo com o mesmo e-mail.
    if ((e as { code?: string }).code === "P2002") return erro("Já existe uma conta com este e-mail.", 409);
    throw e;
  }
  return Response.json({ ok: true }, { status: 201 });
}
