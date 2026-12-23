import { prisma } from "@funcode/db";
import { dataCurta, faixaHoraria } from "@/lib/datas";
import { exigirSessao } from "@/server/guardas";

export const metadata = { title: "Turma" };

const PRESENCA = { PRESENTE: "Presente", FALTA: "Falta", JUSTIFICADA: "Falta justificada" } as const;

export default async function MinhaTurma() {
  const eu = await exigirSessao();
  const turmas = await prisma.cohort.findMany({
    where: { membros: { some: { userId: eu.id } } },
    include: { encontros: { orderBy: { ordem: "asc" }, include: { presencas: { where: { userId: eu.id } } } } },
  });
  return (
    <div className="space-y-4">
      <h1 className="titulo-pagina">Turma</h1>
      {turmas.length === 0 && <p className="card">Você ainda não está em uma turma.</p>}
      {turmas.map((t) => (
        <section key={t.id} className="card">
          <h2 className="text-xl font-bold">{t.nome}</h2>
          <p className="text-tinta-clara">{[t.local, t.sala, t.cidade].filter(Boolean).join(" · ")}</p>
          {t.linkOnline && (
            <a href={t.linkOnline} rel="noreferrer" target="_blank" className="inline-flex min-h-[44px] items-center text-indigo underline">
              Sala virtual
            </a>
          )}
          <ul className="mt-2 divide-y divide-borda">
            {t.encontros.map((e) => (
              <li key={e.id} className="flex flex-wrap gap-2 py-2">
                <span className={e.canceladoEm ? "line-through" : ""}>
                  {e.titulo || `Encontro ${e.ordem}`} · {dataCurta(e.data)} {faixaHoraria(e.horaInicio, e.horaFim)}
                </span>
                <span className="ml-auto text-sm text-cinza">
                  {e.canceladoEm ? "Cancelado" : e.presencas[0] ? PRESENCA[e.presencas[0].situacao] : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
