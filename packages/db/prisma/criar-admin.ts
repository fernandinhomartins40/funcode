// Cria (ou promove) o administrador. Não há senha fixa: sem ADMIN_PASSWORD, uma é sorteada e mostrada uma vez.
//   ADMIN_EMAIL=voce@exemplo.com [ADMIN_PASSWORD=...] [ADMIN_NOME=...] pnpm --filter @funcode/db admin:criar
import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.ADMIN_EMAIL ?? "").toLowerCase().trim();
  const informada = process.env.ADMIN_PASSWORD;
  if (!email) throw new Error("Defina ADMIN_EMAIL.");
  if (informada && informada.length < 12) throw new Error("ADMIN_PASSWORD precisa de ao menos 12 caracteres.");

  // Turma precisa de um curso. O conteúdo das semanas entra depois, pelo mesmo `slug`.
  await prisma.course.upsert({
    where: { slug: "fun-code" },
    update: {},
    create: { slug: "fun-code", titulo: "Fun Code", descricao: "Criar aplicativos e jogos com IA." },
  });

  const existente = await prisma.user.findUnique({ where: { email } });
  const senha = informada ?? randomBytes(18).toString("base64url");
  const senhaHash = await bcrypt.hash(senha, 12);

  if (existente) {
    // Sem senha informada, a atual é mantida. Conta suspensa volta: este comando é a saída de quem ficou sem admin.
    await prisma.user.update({
      where: { id: existente.id },
      data: { papel: "ADMIN", situacao: "ATIVO", ...(informada ? { senhaHash } : {}) },
    });
    if (informada) await prisma.session.deleteMany({ where: { userId: existente.id } });
    console.log("Conta promovida a administrador.");
    return;
  }

  await prisma.user.create({
    data: { email, nome: process.env.ADMIN_NOME?.trim() || "Administrador", senhaHash, papel: "ADMIN" },
  });
  console.log("Administrador criado.");
  if (!informada) console.log(`Senha (anote agora, não será mostrada de novo): ${senha}`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
