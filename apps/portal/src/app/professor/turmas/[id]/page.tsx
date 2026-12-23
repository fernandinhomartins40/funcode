import { notFound } from "next/navigation";
import { ChamadaEncontro } from "@/components/chamada-encontro";
import { Avatar, Cabecalho } from "@/components/pecas";
import { ResumoTurma } from "@/components/resumo-turma";
import { MODALIDADE, SITUACAO_TURMA } from "@/lib/texto";
import { registrarPresenca } from "@/server/acoes-turmas";
import { exigirInstrutor } from "@/server/guardas";
import { obterTurma } from "@/server/turmas";

export const metadata = { title: "Turma" };

export default async function TurmaDoProfessor({ params }: { params: Promise<{ id: string }> }) {
  const eu = await exigirInstrutor();
  const turma = await obterTurma((await params).id);
  // Turma de outro instrutor responde como se não existisse.
  if (!turma || (eu.papel !== "ADMIN" && turma.instrutorId !== eu.id)) notFound();
  const marcas = turma.encontros.filter((e) => !e.canceladoEm).flatMap((e) => e.presencas);
  return (
    <div className="space-y-5">
      <Cabecalho titulo={turma.nome} voltar={{ href: "/professor", rotulo: "Minhas turmas" }} apoio={`${MODALIDADE[turma.modalidade]}, ${SITUACAO_TURMA[turma.situacao].toLowerCase()}`} />
      <ResumoTurma turma={turma} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <ChamadaEncontro
          cohortId={turma.id}
          encontros={turma.encontros}
          alunos={turma.membros.map((m) => ({ id: m.user.id, nome: m.user.nome, telefone: m.user.telefone }))}
          acao={registrarPresenca}
        />
        <section className="painel">
          <h2 className="titulo-painel mb-3">Presença por aluno</h2>
          {turma.membros.length === 0 && <p className="text-suave">Ninguém na turma ainda.</p>}
          <ul className="lista">
            {turma.membros.map((m) => {
              const dele = marcas.filter((p) => p.userId === m.user.id);
              const faltas = dele.filter((p) => p.situacao === "FALTA").length;
              return (
                <li key={m.id} className="flex items-center gap-3 text-sm">
                  <Avatar nome={m.user.nome} />
                  <span className="flex-1 font-semibold">{m.user.nome}</span>
                  <span className={faltas > 1 ? "selo-alerta" : "selo"}>
                    {dele.length ? `${dele.filter((p) => p.situacao === "PRESENTE").length} de ${dele.length}` : "Sem chamada"}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
