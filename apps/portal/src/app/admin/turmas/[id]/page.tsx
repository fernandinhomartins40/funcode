import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@funcode/db";
import { ChamadaEncontro } from "@/components/chamada-encontro";
import { EditorEncontros } from "@/components/editor-encontros";
import { FormAcao } from "@/components/form-acao";
import { FormularioTurma } from "@/components/formulario-turma";
import { Avatar, Cabecalho } from "@/components/pecas";
import { ResumoTurma } from "@/components/resumo-turma";
import { paraInputDate } from "@/lib/datas";
import { MODALIDADE, plural, SITUACAO_TURMA } from "@/lib/texto";
import * as acoes from "@/server/acoes-turmas";
import { exigirAdmin } from "@/server/guardas";
import { obterTurma } from "@/server/turmas";

export const metadata = { title: "Turma" };

export default async function Turma({ params }: { params: Promise<{ id: string }> }) {
  await exigirAdmin();
  const [turma, cursos, instrutores] = await Promise.all([
    obterTurma((await params).id),
    prisma.course.findMany({ orderBy: { ordem: "asc" }, select: { id: true, titulo: true } }),
    prisma.user.findMany({ where: { papel: { not: "ALUNO" } }, orderBy: { nome: "asc" }, select: { id: true, nome: true, papel: true } }),
  ]);
  if (!turma) notFound();
  const professor = instrutores.find((i) => i.id === turma.instrutorId)?.nome;
  return (
    <div className="space-y-5">
      <Cabecalho
        titulo={turma.nome}
        voltar={{ href: "/admin/turmas", rotulo: "Turmas" }}
        apoio={
          <span className="flex flex-wrap items-center gap-2 pt-1">
            <span className="selo-roxo">{SITUACAO_TURMA[turma.situacao]}</span>
            <span className="selo">{MODALIDADE[turma.modalidade]}</span>
            <span className="text-sm">{professor ? `Professor: ${professor}` : "Sem professor"}</span>
          </span>
        }
      >
        <nav aria-label="Nesta página" className="flex flex-wrap gap-1">
          {[["#chamada", "Chamada"], ["#encontros", "Encontros"], ["#alunos", "Alunos"], ["#dados", "Dados"]].map(([href, r]) => (
            <a key={href} href={href} className="btn-fantasma">{r}</a>
          ))}
        </nav>
      </Cabecalho>

      <ResumoTurma turma={turma} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <div id="chamada">
            <ChamadaEncontro
              cohortId={turma.id}
              encontros={turma.encontros}
              alunos={turma.membros.map((m) => ({ id: m.user.id, nome: m.user.nome, telefone: m.user.telefone }))}
              acao={acoes.registrarPresenca}
            />
          </div>
          <div id="encontros">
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
          </div>
          <section id="dados" className="painel">
            <h2 className="titulo-painel mb-4">Dados da turma</h2>
            <FormularioTurma
              key={turma.atualizadoEm.toISOString()}
              acao={acoes.salvarTurma}
              cursos={cursos}
              instrutores={instrutores}
              inicial={{ ...turma, inicioEm: paraInputDate(turma.inicioEm), fimEm: paraInputDate(turma.fimEm), inscritos: turma.membros.length }}
            />
          </section>
        </div>
        <div className="space-y-5">
          <section id="alunos" className="painel">
            <h2 className="titulo-painel mb-3">Alunos ({turma.membros.length})</h2>
            <FormAcao acao={acoes.adicionarMembro} botao="Adicionar" className="mb-3 flex flex-wrap items-end gap-2 [&>p]:w-full">
              <input type="hidden" name="cohortId" value={turma.id} />
              <div className="flex-1 basis-48">
                <label htmlFor="email-membro" className="rotulo">E-mail de uma conta</label>
                <input id="email-membro" name="email" type="email" required className="campo" />
              </div>
            </FormAcao>
            {turma.membros.length === 0 && <p className="text-suave">Ninguém na turma ainda.</p>}
            <ul className="lista max-h-[560px] overflow-y-auto pr-1">
              {turma.membros.map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  <Avatar nome={m.user.nome} />
                  <Link href={`/admin/alunos/${m.user.id}`} className="flex-1 hover:underline">
                    <span className="block text-sm font-semibold">{m.user.nome}</span>
                    <span className="block break-all text-[13px] text-fraco">{m.user.email}</span>
                  </Link>
                  <form action={acoes.removerMembro}>
                    <input type="hidden" name="cohortId" value={turma.id} />
                    <input type="hidden" name="userId" value={m.user.id} />
                    <button type="submit" aria-label={`Tirar ${m.user.nome} da turma`} className="btn-fantasma text-sm">Tirar</button>
                  </form>
                </li>
              ))}
            </ul>
            {turma.membros.length > 9 && <p className="dica">{plural(turma.membros.length, "aluno", "alunos")}. Role a lista para ver todos.</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
