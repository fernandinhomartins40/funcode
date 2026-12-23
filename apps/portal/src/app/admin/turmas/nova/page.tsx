import { prisma } from "@funcode/db";
import { NovaTurma } from "./nova-turma";
import { Cabecalho } from "@/components/pecas";
import { exigirAdmin } from "@/server/guardas";

export const metadata = { title: "Nova turma" };

export default async function PaginaNovaTurma() {
  await exigirAdmin();
  const [cursos, instrutores] = await Promise.all([
    prisma.course.findMany({ orderBy: { ordem: "asc" }, select: { id: true, titulo: true } }),
    prisma.user.findMany({ where: { papel: { not: "ALUNO" } }, orderBy: { nome: "asc" }, select: { id: true, nome: true, papel: true } }),
  ]);
  return (
    <div className="max-w-3xl space-y-5">
      <Cabecalho titulo="Nova turma" voltar={{ href: "/admin/turmas", rotulo: "Turmas" }} apoio="Depois de criar, gere os encontros e inclua os alunos." />
      <section className="painel sm:!p-7">
        {cursos.length === 0 ? <p>Nenhum curso cadastrado.</p> : <NovaTurma cursos={cursos} instrutores={instrutores} />}
      </section>
    </div>
  );
}
