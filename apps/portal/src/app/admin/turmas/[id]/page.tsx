import { notFound } from "next/navigation";
import { prisma } from "@funcode/db";
import { ChamadaEncontro } from "@/components/chamada-encontro";
import { EditorEncontros } from "@/components/editor-encontros";
import { FormAcao } from "@/components/form-acao";
import { FormularioTurma } from "@/components/formulario-turma";
import { paraInputDate } from "@/lib/datas";
import * as acoes from "@/server/acoes-turmas";
import { exigirAdmin } from "@/server/guardas";
import { obterTurma } from "@/server/turmas";

export default async function Turma({ params }: { params: Promise<{ id: string }> }) {
  await exigirAdmin();
  const [turma, cursos, instrutores] = await Promise.all([
    obterTurma((await params).id),
    prisma.course.findMany({ orderBy: { ordem: "asc" }, select: { id: true, titulo: true } }),
    prisma.user.findMany({ where: { papel: { not: "ALUNO" } }, orderBy: { nome: "asc" }, select: { id: true, nome: true, papel: true } }),
  ]);
  if (!turma) notFound();
  return (
    <div className="space-y-4">
      <h1 className="titulo-pagina">{turma.nome}</h1>
      <section className="card">
        <h2 className="mb-3 text-xl font-extrabold">Alunos ({turma.membros.length})</h2>
        <ul className="divide-y divide-borda">
          {turma.membros.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-2 py-1">
              <span>{m.user.nome} <span className="text-sm text-cinza">{m.user.email}</span></span>
              <form action={acoes.removerMembro} className="ml-auto">
                <input type="hidden" name="cohortId" value={turma.id} />
                <input type="hidden" name="userId" value={m.user.id} />
                <button type="submit" className="btn-fantasma">Tirar</button>
              </form>
            </li>
          ))}
        </ul>
        <FormAcao acao={acoes.adicionarMembro} botao="Adicionar aluno" className="mt-3 space-y-3">
          <input type="hidden" name="cohortId" value={turma.id} />
          <input name="email" type="email" required placeholder="E-mail de uma conta" aria-label="E-mail do aluno" className="campo" />
        </FormAcao>
      </section>
      <EditorEncontros
        cohortId={turma.id}
        modalidadeTurma={turma.modalidade}
        encontros={turma.encontros.map((e) => ({ ...e, presencasRegistradas: e.presencas.length }))}
        acaoGerar={acoes.gerarEncontrosEmSerie}
        acaoAdicionar={acoes.adicionarEncontro}
        acaoEditar={acoes.editarEncontro}
        acaoCancelar={acoes.cancelarEncontro}
        acaoReativar={acoes.reativarEncontro}
        acaoRemover={acoes.removerEncontro}
      />
      <ChamadaEncontro
        cohortId={turma.id}
        encontros={turma.encontros}
        alunos={turma.membros.map((m) => ({ id: m.user.id, nome: m.user.nome, telefone: m.user.telefone }))}
        acao={acoes.registrarPresenca}
      />
      <section className="card">
        <h2 className="mb-3 text-xl font-extrabold">Dados da turma</h2>
        <FormularioTurma
          key={turma.atualizadoEm.toISOString()}
          acao={acoes.salvarTurma}
          cursos={cursos}
          instrutores={instrutores}
          inicial={{ ...turma, inicioEm: paraInputDate(turma.inicioEm), fimEm: paraInputDate(turma.fimEm), inscritos: turma.membros.length }}
        />
      </section>
    </div>
  );
}
