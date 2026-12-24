import { notFound } from "next/navigation";
import { Comecar } from "@/components/aula/comecar";
import { Controle } from "@/components/aula/controle";
import { Cabecalho, Vazio } from "@/components/pecas";
import { aoVivo } from "@/lib/aula";
import { dataLonga } from "@/lib/datas";
import { plural } from "@/lib/texto";
import { encontroDaEquipe, estadoDoProfessor, roteirosDoCurso, sessaoDe, slidesDe } from "@/server/aula";
import { entradaDaTurma } from "@/server/aula-entrada";
import { exigirInstrutor } from "@/server/guardas";

export const metadata = { title: "Aula ao vivo" };

export default async function AulaDoProfessor({ params }: { params: Promise<{ id: string }> }) {
  const eu = await exigirInstrutor();
  const encontro = await encontroDaEquipe(eu, (await params).id);
  if (!encontro) notFound();
  const sessao = await sessaoDe(encontro.id);
  const vivo = sessao && aoVivo(sessao);
  const nome = encontro.titulo || `Encontro ${encontro.ordem}`;
  const cabecalho = (
    <Cabecalho titulo={vivo ? sessao.script.titulo : nome} voltar={{ href: `/professor/turmas/${encontro.cohort.id}/encontros`, rotulo: encontro.cohort.nome }} apoio={vivo ? nome : dataLonga(encontro.data)} />
  );

  if (vivo) {
    return (
      <div className="space-y-5">
        {cabecalho}
        <Controle encontroId={encontro.id} sessao={sessao.id} slides={await slidesDe(sessao.scriptId)} inicial={await estadoDoProfessor(encontro.id)} entrada={await entradaDaTurma()} />
      </div>
    );
  }

  const semanas = await roteirosDoCurso(encontro.cohort.courseId);
  const daSessao = sessao?.script.ordem ?? null;
  const escolhida = [daSessao, encontro.ordem, semanas[0]?.ordem].find((o) => semanas.some((s) => s.ordem === o)) ?? 0;
  return (
    <div className="space-y-5">
      {cabecalho}
      {encontro.canceladoEm ? (
        <Vazio titulo="Este encontro foi cancelado" imagem="pensativo">
          <p>Para dar a aula, peça ao administrador para reativar o encontro.</p>
        </Vazio>
      ) : !semanas.length ? (
        <Vazio titulo="Os slides ainda não foram carregados" imagem="pensativo">
          <p>Peça ao administrador para rodar o carregamento do conteúdo (seed). Depois disso, a aula aparece aqui.</p>
        </Vazio>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <section className="painel !p-6">
            <h2 className="titulo-painel mb-4">{sessao ? "A aula foi encerrada" : "Dar esta aula"}</h2>
            <Comecar encontroId={encontro.id} semanas={semanas} escolhida={escolhida} retomar={daSessao} />
            {sessao && <p className="mt-3 text-sm text-fraco">A aula chegou a {plural(sessao.maiorPasso, "slide", "slides")}. A turma já vê o resumo; ao retomar, os celulares voltam ao vivo.</p>}
          </section>
          <section className="painel !p-6">
            <h2 className="titulo-painel mb-3">Antes de começar</h2>
            <ol className="lista text-suave">
              <li>Ligue o computador ao projetor e estenda a tela, sem duplicar.</li>
              <li>Comece a aula, clique em <strong className="text-texto">Abrir o telão</strong> e arraste a janela para o projetor. A tecla F abre em tela cheia.</li>
              <li>As anotações e a resposta certa ficam só nesta tela, nunca no telão.</li>
              <li>Setas e passador de slides avançam e voltam. Fechou sem querer? A aula continua no mesmo slide.</li>
            </ol>
          </section>
        </div>
      )}
    </div>
  );
}
