import { EditorEncontros } from "@/components/editor-encontros";
import * as acoes from "@/server/acoes-turmas";
import { turmaDoAdmin } from "@/server/turmas";

export const metadata = { title: "Encontros" };

export default async function Encontros({ params }: { params: Promise<{ id: string }> }) {
  const turma = await turmaDoAdmin((await params).id);
  return (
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
  );
}
