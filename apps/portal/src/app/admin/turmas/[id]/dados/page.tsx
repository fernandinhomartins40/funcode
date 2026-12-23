import { prisma } from "@funcode/db";
import { FormularioTurma } from "@/components/formulario-turma";
import { paraInputDate, dataCurta } from "@/lib/datas";
import { MODALIDADE } from "@/lib/texto";
import { salvarTurma } from "@/server/acoes-turmas";
import { turmaDoAdmin } from "@/server/turmas";

export const metadata = { title: "Dados da turma" };

export default async function DadosDaTurma({ params }: { params: Promise<{ id: string }> }) {
  const turma = await turmaDoAdmin((await params).id);
  const [cursos, instrutores] = await Promise.all([
    prisma.course.findMany({ orderBy: { ordem: "asc" }, select: { id: true, titulo: true } }),
    prisma.user.findMany({ where: { papel: { not: "ALUNO" } }, orderBy: { nome: "asc" }, select: { id: true, nome: true, papel: true } }),
  ]);
  const quemVe =
    turma.situacao === "INSCRICOES_ABERTAS"
      ? "Qualquer aluno vê o nome, a cidade, o início e se há vaga. O resto, só quem está na turma."
      : "Só quem está na turma vê. Para aparecer aos outros alunos, abra as inscrições.";
  const linhas = [
    ["Modalidade", MODALIDADE[turma.modalidade]],
    ["Cidade", [turma.cidade, turma.uf].filter(Boolean).join(", ")],
    ["Local", [turma.local, turma.sala].filter(Boolean).join(", ")],
    ["Professor", turma.instrutor?.nome ?? ""],
    ["Início", turma.inicioEm ? dataCurta(turma.inicioEm) : ""],
  ].filter(([, v]) => v);

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <section className="painel sm:!p-6">
        <h2 className="titulo-painel mb-4">Dados da turma</h2>
        <FormularioTurma
          key={turma.atualizadoEm.toISOString()}
          acao={salvarTurma}
          cursos={cursos}
          instrutores={instrutores}
          inicial={{ ...turma, inicioEm: paraInputDate(turma.inicioEm), fimEm: paraInputDate(turma.fimEm), inscritos: turma.membros.length }}
        />
      </section>
      <section className="painel xl:sticky xl:top-8">
        <h2 className="titulo-painel">Como o aluno vê</h2>
        <p className="mt-1 text-sm text-fraco">{quemVe}</p>
        <div className="mt-4 rounded-xl bg-chao p-4">
          <p className="font-titulo text-lg font-extrabold">{turma.nome}</p>
          {turma.descricao && <p className="mt-1 text-sm text-suave">{turma.descricao}</p>}
          <dl className="lista mt-3 text-sm">
            {linhas.map(([r, v]) => (
              <div key={r} className="flex justify-between gap-3 py-2"><dt className="text-fraco">{r}</dt><dd className="text-right">{v}</dd></div>
            ))}
          </dl>
        </div>
        <p className="mt-3 text-sm text-fraco">As observações internas não aparecem para o aluno.</p>
      </section>
    </div>
  );
}
