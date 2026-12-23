import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Clock } from "lucide-react";
import { prisma } from "@funcode/db";
import type { Bloco, Exercicio as ExercicioDoConteudo, Missao } from "@funcode/db/conteudo";
import { BlocoDaLicao } from "@/components/blocos";
import { Exercicio } from "@/components/exercicio";
import { Barra } from "@/components/pecas";
import { Rico } from "@/components/rico";
import { plural } from "@/lib/texto";
import { concluirLicao } from "@/server/acoes-conta";
import { painelDoAluno } from "@/server/aluno";
import { publico } from "@/server/exercicios";
import { exigirSessao } from "@/server/guardas";
import { licaoDo } from "@/server/trilha";

export const metadata = { title: "Lição" };

export default async function Licao({ params }: { params: Promise<{ id: string }> }) {
  const eu = await exigirSessao();
  const licao = await licaoDo(eu.id, (await params).id);
  if (!licao) notFound();
  const blocos = (licao.conteudo as { blocos?: Bloco[] } | null)?.blocos ?? [];
  const [{ cursos }, missoes] = await Promise.all([
    painelDoAluno(eu.id),
    prisma.missao.findMany({ where: { id: { in: blocos.flatMap((b) => (b.tipo === "missao" ? [b.id] : [])) }, arquivada: false } }),
  ]);
  const modulos = cursos.find((c) => c.id === licao.module.courseId)?.modulos.filter((m) => m.liberado) ?? [];
  const semana = modulos.find((m) => m.id === licao.moduleId);
  const todas = modulos.flatMap((m) => m.licoes);
  const i = todas.findIndex((l) => l.id === licao.id);
  const anterior = todas[i - 1];
  const seguinte = todas[i + 1];
  const nomeDaSemana = licao.module.extra ? "Módulo à parte" : `Semana ${licao.module.ordem}`;
  const posicao = semana ? semana.licoes.findIndex((l) => l.id === licao.id) + 1 : 0;

  // Ao navegador vai só a parte pública de cada exercício; o gabarito fica aqui.
  const exercicios = blocos.flatMap((b) => {
    const linha = b.tipo === "exercicio" && licao.exercicios.find((x) => x.id === b.id);
    if (!linha) return [];
    const salva = licao.progressos[0]?.respostas.filter((r) => r.exerciseId === linha.id && r.versao === linha.versao).at(-1);
    return [publico(linha.conteudo as unknown as ExercicioDoConteudo, salva?.resposta)];
  });
  const resolvidos = exercicios.filter((e) => e.resolvido).length;

  return (
    <div className="grid items-start gap-x-8 gap-y-6 xl:grid-cols-[minmax(0,1fr)_300px]">
      <article className="mx-auto w-full max-w-[760px] space-y-5">
        <header>
          <Link href={`/app/trilha#semana-${licao.module.ordem}`} className="link -mt-2 text-sm">
            <span aria-hidden="true">←</span> Trilha
          </Link>
          <div className="flex items-start gap-4">
            {!licao.module.extra && (
              <span aria-hidden="true" className="porta mt-1 hidden h-[72px] w-14 shrink-0 place-items-center bg-roxo font-titulo text-2xl font-extrabold text-white sm:grid">
                {licao.module.ordem}
              </span>
            )}
            <div>
              <p className="text-sm font-semibold text-lima">
                {nomeDaSemana}
                {posicao > 0 && `, lição ${posicao} de ${semana!.licoes.length}`}
              </p>
              <h1 className="text-[28px] font-extrabold leading-[1.15] sm:text-[36px]">{licao.titulo}</h1>
              {licao.subtitulo && <p className="mt-2 text-[17px] leading-7 text-suave">{licao.subtitulo}</p>}
              <p className="mt-3 flex flex-wrap gap-2">
                <span className="selo">
                  <Clock aria-hidden="true" className="h-3.5 w-3.5" /> {licao.tempoEstimado} min
                </span>
                {exercicios.length > 0 && <span className="selo">{plural(exercicios.length, "exercício", "exercícios")}</span>}
                {licao.concluida && (
                  <span className="selo-lima">
                    <Check aria-hidden="true" className="h-3.5 w-3.5" /> Concluída
                  </span>
                )}
              </p>
            </div>
          </div>
        </header>

        <div className="space-y-5 border-t border-linha pt-6">
          {blocos.length === 0 && <p className="text-suave">O texto desta lição ainda não foi publicado.</p>}
          {blocos.map((b, n) => {
            if (b.tipo !== "exercicio") return <BlocoDaLicao key={n} bloco={b} missoes={missoes.map((m) => m.conteudo as unknown as Missao)} />;
            const k = exercicios.findIndex((e) => e.id === b.id);
            return k < 0 ? null : <Exercicio key={`${licao.id}-${b.id}`} licaoId={licao.id} exercicio={exercicios[k]!} numero={k + 1} total={exercicios.length} />;
          })}
        </div>

        <footer className="painel !mt-10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="titulo-painel">{licao.concluida ? "Lição concluída" : "Terminou de ler e praticar?"}</h2>
              {exercicios.length > 0 && (
                <p className="text-sm text-suave">
                  {resolvidos === exercicios.length ? "Exercícios resolvidos ao abrir esta página: todos." : `Exercícios resolvidos ao abrir esta página: ${resolvidos} de ${exercicios.length}.`}
                </p>
              )}
            </div>
            {!licao.concluida ? (
              <form action={concluirLicao} className="max-sm:w-full">
                <input type="hidden" name="id" value={licao.id} />
                <button type="submit" className="btn-primario max-sm:w-full">
                  <Check aria-hidden="true" className="h-4 w-4" /> Marcar como concluída
                </button>
              </form>
            ) : (
              <span aria-hidden="true" className="porta grid h-12 w-10 place-items-center bg-lima text-noite">
                <Check className="h-6 w-6" />
              </span>
            )}
          </div>
          {(anterior || seguinte) && (
            <nav aria-label="Outras lições" className="grid gap-3 border-t border-linha pt-4 sm:grid-cols-2">
              {anterior && (
                <Link href={`/app/licao/${anterior.id}`} className="flex min-h-[64px] items-center gap-3 rounded-xl bg-chao px-4 py-2.5 hover:bg-alto">
                  <ArrowLeft aria-hidden="true" className="h-5 w-5 shrink-0 text-lilas" />
                  <span>
                    <span className="block text-[13px] text-fraco">Lição anterior</span>
                    <span className="font-semibold">{anterior.titulo}</span>
                  </span>
                </Link>
              )}
              {seguinte && (
                <Link href={`/app/licao/${seguinte.id}`} className={`flex min-h-[64px] items-center justify-end gap-3 rounded-xl px-4 py-2.5 text-right sm:col-start-2 ${licao.concluida ? "bg-lima text-noite hover:bg-lima-claro" : "bg-chao hover:bg-alto"}`}>
                  <span>
                    <span className={`block text-[13px] ${licao.concluida ? "" : "text-fraco"}`}>Próxima lição</span>
                    <span className="font-semibold">{seguinte.titulo}</span>
                  </span>
                  <ArrowRight aria-hidden="true" className="h-5 w-5 shrink-0" />
                </Link>
              )}
            </nav>
          )}
        </footer>
      </article>

      {semana && (
        <aside aria-labelledby="nesta" className="painel xl:sticky xl:top-8">
          <h2 id="nesta" className="titulo-painel">{semana.titulo}</h2>
          {semana.projeto && (
            <p className="mb-3 mt-1 text-sm text-suave">
              <strong className="text-lima">Projeto:</strong> <Rico>{semana.projeto}</Rico>
            </p>
          )}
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
