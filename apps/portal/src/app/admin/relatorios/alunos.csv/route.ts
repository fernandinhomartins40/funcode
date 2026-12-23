import { prisma } from "@funcode/db";
import { exigirAdmin } from "@/server/guardas";

/** Célula de CSV. Texto que começa como fórmula ganha um apóstrofo, para a planilha não executar. */
const celula = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`;

export async function GET() {
  await exigirAdmin();
  const alunos = await prisma.user.findMany({
    where: { papel: "ALUNO" },
    orderBy: { nome: "asc" },
    select: { nome: true, email: true, telefone: true, situacao: true, criadoEm: true },
  });
  const linhas = [
    ["Nome", "E-mail", "Telefone", "Situação", "Criada em"],
    ...alunos.map((a) => [a.nome, a.email, a.telefone ?? "", a.situacao, a.criadoEm.toISOString().slice(0, 10)]),
  ];
  return new Response("\uFEFF" + linhas.map((l) => l.map(celula).join(";")).join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="alunos.csv"',
      "Cache-Control": "no-store",
    },
  });
}
