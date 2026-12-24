import { notFound } from "next/navigation";
import { Celular } from "@/components/aula/celular";
import { Resumo } from "@/components/aula/resumo";
import { Cabecalho } from "@/components/pecas";
import { aoVivo } from "@/lib/aula";
import { dataLonga } from "@/lib/datas";
import { encontroDoAluno, estadoDoAluno, resumoDa, sessaoDe } from "@/server/aula";
import { exigirSessao } from "@/server/guardas";

export const metadata = { title: "Aula" };

export default async function AulaNoCelular({ params }: { params: Promise<{ id: string }> }) {
  const eu = await exigirSessao();
  // Suspenso, de outra turma ou endereço inventado: a mesma resposta.
  const encontro = eu.situacao === "SUSPENSO" ? null : await encontroDoAluno(eu.id, (await params).id);
  if (!encontro) notFound();
  const sessao = await sessaoDe(encontro.id);
  const encerrada = sessao && !aoVivo(sessao);
  return (
    <div className="mx-auto max-w-[680px] space-y-4">
      <Cabecalho
        titulo={sessao?.script.titulo ?? (encontro.titulo || `Encontro ${encontro.ordem}`)}
        voltar={{ href: "/app/turma", rotulo: encontro.cohort.nome }}
        apoio={encerrada ? `Resumo da aula de ${dataLonga(encontro.data)}` : undefined}
      />
      {encerrada ? <Resumo {...await resumoDa(sessao, eu.id)} /> : <Celular encontroId={encontro.id} inicial={await estadoDoAluno(eu.id, encontro.id)} />}
    </div>
  );
}
