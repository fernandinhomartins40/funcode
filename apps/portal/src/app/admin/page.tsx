import { prisma } from "@funcode/db";
import { exigirAdmin } from "@/server/guardas";

export const metadata = { title: "Admin" };

export default async function PainelAdmin() {
  await exigirAdmin();
  const semana = new Date(Date.now() - 7 * 86_400_000);
  const [alunos, novos, turmas, matriculas] = await Promise.all([
    prisma.user.count({ where: { papel: "ALUNO" } }),
    prisma.user.count({ where: { papel: "ALUNO", criadoEm: { gte: semana } } }),
    prisma.cohort.count(),
    prisma.enrollment.count(),
  ]);
  const cartoes = [
    ["Alunos", alunos],
    ["Novos em 7 dias", novos],
    ["Turmas", turmas],
    ["Matrículas", matriculas],
  ] as const;
  return (
    <div className="space-y-4">
      <h1 className="titulo-pagina">Visão geral</h1>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cartoes.map(([rotulo, valor]) => (
          <div key={rotulo} className="card">
            <p className="text-sm text-tinta-clara">{rotulo}</p>
            <p className="font-titulo text-3xl font-extrabold">{valor}</p>
          </div>
        ))}
      </div>
      <a href="/admin/relatorios/alunos.csv" className="btn-secundario">Baixar lista de alunos (CSV)</a>
    </div>
  );
}
