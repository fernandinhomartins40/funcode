import { notFound } from "next/navigation";
import { ChamadaEncontro } from "@/components/chamada-encontro";
import { registrarPresenca } from "@/server/acoes-turmas";
import { exigirInstrutor } from "@/server/guardas";
import { obterTurma } from "@/server/turmas";

export default async function TurmaDoProfessor({ params }: { params: Promise<{ id: string }> }) {
  const eu = await exigirInstrutor();
  const turma = await obterTurma((await params).id);
  // Turma de outro instrutor responde como se não existisse.
  if (!turma || (eu.papel !== "ADMIN" && turma.instrutorId !== eu.id)) notFound();
  return (
    <div className="space-y-4">
      <h1 className="titulo-pagina">{turma.nome}</h1>
      <ChamadaEncontro
        cohortId={turma.id}
        encontros={turma.encontros}
        alunos={turma.membros.map((m) => ({ id: m.user.id, nome: m.user.nome, telefone: m.user.telefone }))}
        acao={registrarPresenca}
      />
    </div>
  );
}
