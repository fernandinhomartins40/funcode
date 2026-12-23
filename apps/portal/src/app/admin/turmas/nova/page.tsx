import { prisma } from "@funcode/db";
import { NovaTurma } from "./nova-turma";
import { exigirAdmin } from "@/server/guardas";

export const metadata = { title: "Nova turma" };

export default async function PaginaNovaTurma() {
  await exigirAdmin();
  const [cursos, instrutores] = await Promise.all([
    prisma.course.findMany({ orderBy: { ordem: "asc" }, select: { id: true, titulo: true } }),
    prisma.user.findMany({ where: { papel: { not: "ALUNO" } }, orderBy: { nome: "asc" }, select: { id: true, nome: true, papel: true } }),
  ]);
  return (
    <div className="space-y-4">
      <h1 className="titulo-pagina">Nova turma</h1>
      <section className="card">
        {cursos.length === 0 ? <p>Nenhum curso cadastrado.</p> : <NovaTurma cursos={cursos} instrutores={instrutores} />}
      </section>
    </div>
  );
}
