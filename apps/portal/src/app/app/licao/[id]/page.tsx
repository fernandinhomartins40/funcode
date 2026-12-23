import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Clock } from "lucide-react";
import { Barra, Cabecalho } from "@/components/pecas";
import { concluirLicao } from "@/server/acoes-conta";
import { painelDoAluno } from "@/server/aluno";
import { exigirSessao } from "@/server/guardas";
import { licaoDo } from "@/server/trilha";

export const metadata = { title: "Lição" };

export default async function Licao({ params }: { params: Promise<{ id: string }> }) {
  const eu = await exigirSessao();
  const licao = await licaoDo(eu.id, (await params).id);
  if (!licao) notFound();
  // ponytail: só texto corrido. A P3 define o formato da lição a partir de conteudo/semanas.
  const texto = String((licao.conteudo as { texto?: unknown } | null)?.texto ?? "");
  const { cursos } = await painelDoAluno(eu.id);
  const modulos = cursos.find((c) => c.id === licao.module.courseId)?.modulos.filter((m) => m.liberado) ?? [];
  const semana = modulos.find((m) => m.id === licao.moduleId);
  const todas = modulos.flatMap((m) => m.licoes);
  const i = todas.findIndex((l) => l.id === licao.id);
  const anterior = todas[i - 1];
  const seguinte = todas[i + 1];
  const nomeDaSemana = licao.module.extra ? "Módulo à parte" : `Semana ${licao.module.ordem}`;

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
      <article className="space-y-5">
        <Cabecalho
          titulo={licao.titulo}
          voltar={{ href: `/app/trilha#semana-${licao.module.ordem}`, rotulo: "Trilha" }}
          apoio={
            <span className="flex flex-wrap items-center gap-2 pt-1">
              <span className="selo">{nomeDaSemana}</span>
              <span className="selo">
                <Clock aria-hidden="true" className="h-3.5 w-3.5" /> {licao.tempoEstimado} min
              </span>
              {licao.concluida && (
                <span className="selo-lima">
                  <Check aria-hidden="true" className="h-3.5 w-3.5" /> Concluída
                </span>
              )}
            </span>
          }
        />
        <div className="painel !p-6 sm:!p-9">
          <div className="max-w-[68ch] space-y-4">
            {licao.subtitulo && <p className="font-titulo text-lg font-semibold text-lilas">{licao.subtitulo}</p>}
            {texto ? (
              <p className="whitespace-pre-line text-[17px] leading-[1.75]">{texto}</p>
            ) : (
              <p className="text-suave">O texto desta lição ainda não foi publicado.</p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!licao.concluida && (
            <form action={concluirLicao}>
              <input type="hidden" name="id" value={licao.id} />
              <button type="submit" className="btn-primario">
                <Check aria-hidden="true" className="h-4 w-4" /> Marcar como concluída
              </button>
            </form>
          )}
          {seguinte && (
            <Link href={`/app/licao/${seguinte.id}`} className={licao.concluida ? "btn-primario" : "btn-secundario"}>
              Próxima lição
            </Link>
          )}
          {anterior && (
            <Link href={`/app/licao/${anterior.id}`} className="btn-fantasma">
              Lição anterior
            </Link>
          )}
        </div>
      </article>

      {semana && (
        <aside aria-labelledby="nesta" className="painel xl:sticky xl:top-8">
          <h2 id="nesta" className="titulo-painel">{nomeDaSemana}</h2>
          <p className="mb-3 text-sm text-suave">{semana.titulo}</p>
          <Barra valor={semana.licoes.filter((l) => l.concluida).length} total={semana.licoes.length} rotulo="Lições concluídas na semana" />
          <ol className="mt-3 grid gap-1">
            {semana.licoes.map((l, n) => (
              <li key={l.id}>
                <Link
                  href={`/app/licao/${l.id}`}
                  aria-current={l.id === licao.id ? "page" : undefined}
                  className={`flex min-h-[46px] items-center gap-3 rounded-xl px-2 py-1.5 text-sm hover:bg-alto ${l.id === licao.id ? "bg-alto font-semibold" : "text-suave"}`}
                >
                  <span aria-hidden="true" className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-bold ${l.concluida ? "bg-lima text-noite" : "bg-chao text-fraco"}`}>
                    {l.concluida ? <Check className="h-3.5 w-3.5" /> : n + 1}
                  </span>
                  {l.titulo}
                  {l.concluida && <span className="sr-only"> (concluída)</span>}
                </Link>
              </li>
            ))}
          </ol>
        </aside>
      )}
    </div>
  );
}
