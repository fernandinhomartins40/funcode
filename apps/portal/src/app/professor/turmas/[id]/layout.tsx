import { Abas } from "@/components/abas";
import { Cabecalho } from "@/components/pecas";
import { ResumoTurma } from "@/components/resumo-turma";
import { MODALIDADE, SITUACAO_TURMA } from "@/lib/texto";
import { turmaDoProfessor } from "@/server/turmas";

export default async function MolduraDaTurma({ params, children }: { params: Promise<{ id: string }>; children: React.ReactNode }) {
  const turma = await turmaDoProfessor((await params).id);
  const raiz = `/professor/turmas/${turma.id}`;
  return (
    <div className="space-y-5">
      <Cabecalho titulo={turma.nome} voltar={{ href: "/professor", rotulo: "Minhas turmas" }} apoio={`${MODALIDADE[turma.modalidade]}, ${SITUACAO_TURMA[turma.situacao].toLowerCase()}`} />
      <ResumoTurma turma={turma} />
      <Abas
        rotulo="Partes da turma"
        itens={[
          { href: raiz, rotulo: "Chamada" },
          { href: `${raiz}/encontros`, rotulo: "Encontros" },
          { href: `${raiz}/alunos`, rotulo: "Alunos" },
        ]}
      />
      {children}
    </div>
  );
}
