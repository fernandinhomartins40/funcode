import { prisma } from "@funcode/db";
import { Abas } from "@/components/abas";
import { Cabecalho } from "@/components/pecas";
import { ResumoTurma } from "@/components/resumo-turma";
import { MODALIDADE, SITUACAO_TURMA } from "@/lib/texto";
import { chaveDaCidade, turmaDoAdmin } from "@/server/turmas";

export default async function MolduraDaTurma({ params, children }: { params: Promise<{ id: string }>; children: React.ReactNode }) {
  const turma = await turmaDoAdmin((await params).id);
  const cidade = chaveDaCidade(turma);
  const naFila = await prisma.inscricao.count({ where: { fila: turma.id, listaDeEspera: true } });
  const daCidade = cidade ? await prisma.inscricao.count({ where: { fila: cidade, listaDeEspera: true } }) : 0;
  const raiz = `/admin/turmas/${turma.id}`;
  return (
    <div className="space-y-5">
      <Cabecalho
        titulo={turma.nome}
        voltar={{ href: "/admin/turmas", rotulo: "Turmas" }}
        apoio={
          <span className="flex flex-wrap items-center gap-2 pt-1">
            <span className={turma.situacao === "EM_ANDAMENTO" ? "selo-roxo" : turma.situacao === "INSCRICOES_ABERTAS" ? "selo-lima" : "selo"}>{SITUACAO_TURMA[turma.situacao]}</span>
            <span className="selo">{MODALIDADE[turma.modalidade]}</span>
            <span className="text-sm">{[turma.modalidade !== "ONLINE" && turma.cidade ? [turma.cidade, turma.uf].filter(Boolean).join(", ") : null, turma.instrutor ? `Professor: ${turma.instrutor.nome}` : "Sem professor"].filter(Boolean).join(" · ")}</span>
          </span>
        }
      />
      <ResumoTurma turma={turma} naFila={naFila} />
      <Abas
        rotulo="Partes da turma"
        itens={[
          { href: raiz, rotulo: "Chamada" },
          { href: `${raiz}/encontros`, rotulo: "Encontros" },
          { href: `${raiz}/alunos`, rotulo: "Alunos" },
          { href: `${raiz}/espera`, rotulo: "Lista de espera", curto: "Espera", contador: naFila + daCidade },
          { href: `${raiz}/dados`, rotulo: "Dados" },
        ]}
      />
      {children}
    </div>
  );
}
