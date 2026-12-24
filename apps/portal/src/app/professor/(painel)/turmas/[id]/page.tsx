import { ChamadaEncontro } from "@/components/chamada-encontro";
import { Vazio } from "@/components/pecas";
import { PresencaPorAluno } from "@/components/resumo-turma";
import { registrarPresenca } from "@/server/acoes-turmas";
import { turmaDoProfessor } from "@/server/turmas";

export const metadata = { title: "Chamada" };

export default async function ChamadaDoProfessor({ params }: { params: Promise<{ id: string }> }) {
  const turma = await turmaDoProfessor((await params).id);
  const semAlunos = turma.membros.length === 0;
  if (semAlunos || !turma.encontros.some((e) => !e.canceladoEm)) {
    return (
      <Vazio titulo={semAlunos ? "A turma ainda não tem alunos" : "A turma ainda não tem datas"} imagem="pensativo">
        <p>Quem inclui alunos e marca os encontros é o administrador. Quando isso for feito, a chamada aparece aqui.</p>
      </Vazio>
    );
  }
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <ChamadaEncontro
        cohortId={turma.id}
        encontros={turma.encontros}
        alunos={turma.membros.map((m) => ({ id: m.user.id, nome: m.user.nome, telefone: m.user.telefone }))}
        acao={registrarPresenca}
      />
      <section className="painel">
        <h2 className="titulo-painel">Presença por aluno</h2>
        <p className="mb-3 text-sm text-fraco">Encontros em que veio, entre os que tiveram chamada.</p>
        <PresencaPorAluno turma={turma} />
      </section>
    </div>
  );
}
