import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Radio } from "lucide-react";
import { prisma } from "@funcode/db";
import { AtualizarSozinho } from "@/components/atualizar-sozinho";
import { BlocoData, Cabecalho, Vazio } from "@/components/pecas";
import { dataLonga } from "@/lib/datas";
import { hoje } from "@/lib/texto";
import { aulasDoAluno } from "@/server/aula";
import { exigirSessao } from "@/server/guardas";

export const metadata = { title: "Aulas ao vivo" };

export default async function AulasDoAluno() {
  const eu = await exigirSessao();
  if (eu.situacao === "SUSPENSO") {
    return (
      <div className="space-y-5">
        <Cabecalho titulo="Aulas ao vivo" />
        <Vazio titulo="Seu acesso está suspenso" imagem="pensativo">
          <p>Seu progresso continua guardado. Fale com a equipe do Fun Code para reativar.</p>
        </Vazio>
      </div>
    );
  }
  const [aulas, proximos] = await Promise.all([
    aulasDoAluno(eu.id),
    prisma.cohortMeeting.findMany({
      where: { cohort: { membros: { some: { userId: eu.id } } }, canceladoEm: null, data: { gte: hoje() } },
      orderBy: [{ data: "asc" }, { horaInicio: "asc" }],
      take: 1,
      select: { id: true, ordem: true, titulo: true, data: true },
    }),
  ]);
  // Quem lê o código do telão cai aqui: com uma aula só acontecendo, vai direto para ela.
  const vivas = aulas.filter((a) => a.aoVivo);
  if (vivas.length === 1) redirect(`/app/aula/${vivas[0]!.encontroId}`);
  const espera = proximos.filter((p) => p.data.getTime() === hoje().getTime() && !aulas.some((a) => a.encontroId === p.id));

  return (
    <div className="space-y-5">
      <AtualizarSozinho cadaMs={5000} />
      <Cabecalho titulo="Aulas ao vivo" apoio="A aula do telão no seu celular, e o resumo depois." />
      {espera.map((e) => (
        <Link key={e.id} href={`/app/aula/${e.id}`} className="painel flex items-center gap-4 hover:bg-alto">
          <BlocoData data={e.data} destaque />
          <span className="flex-1">
            <span className="titulo-painel block">A aula de hoje</span>
            <span className="text-sm text-suave">Abra e deixe a tela esperando o professor começar.</span>
          </span>
          <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-lilas" />
        </Link>
      ))}
      {aulas.length === 0 ? (
        espera.length === 0 && (
          <Vazio titulo="Nenhuma aula ao vivo agora" imagem="programando">
            <p>Quando o professor começar a aula da sua turma, ela aparece aqui sozinha.</p>
          </Vazio>
        )
      ) : (
        <section aria-label="Aulas" className="painel">
          <ul className="lista">
            {aulas.map((a) => (
              <li key={a.encontroId}>
                <Link href={`/app/aula/${a.encontroId}`} className="flex items-center gap-4 rounded-xl hover:bg-alto">
                  <BlocoData data={a.data} destaque={a.aoVivo} />
                  <span className="flex-1">
                    <span className="block font-semibold leading-snug">{a.aula}</span>
                    <span className="block text-sm text-suave">{a.turma} · {dataLonga(a.data)}</span>
                    <span className="mt-1 block">
                      {a.aoVivo ? <span className="selo-lima"><Radio aria-hidden="true" className="h-3.5 w-3.5" /> Ao vivo</span> : <span className="selo">Ver o resumo</span>}
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-lilas" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
