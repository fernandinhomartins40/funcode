import { prisma } from "@funcode/db";
import { BlocoData, Cabecalho, Onde, Vazio } from "@/components/pecas";
import { dataLonga, faixaHoraria } from "@/lib/datas";
import { contagem, hoje, MODALIDADE, plural, PRESENCA } from "@/lib/texto";
import { exigirSessao } from "@/server/guardas";

export const metadata = { title: "Turma" };

const SELO = { PRESENTE: "selo-lima", FALTA: "selo-perigo", JUSTIFICADA: "selo-alerta" } as const;

export default async function MinhaTurma() {
  const eu = await exigirSessao();
  const turmas = await prisma.cohort.findMany({
    where: { membros: { some: { userId: eu.id } } },
    include: {
      instrutor: { select: { nome: true } },
      encontros: { orderBy: { data: "asc" }, include: { presencas: { where: { userId: eu.id } } } },
    },
  });
  return (
    <div className="space-y-5">
      <Cabecalho titulo="Turma" />
      {turmas.length === 0 && (
        <Vazio titulo="Você ainda não está em uma turma" imagem="boas-vindas">
          <p>Quando a equipe colocar você em uma turma, as datas, o local e a sua presença aparecem aqui.</p>
        </Vazio>
      )}
      {turmas.map((t) => {
        const chamadas = t.encontros.filter((e) => e.presencas[0]);
        const presente = chamadas.filter((e) => e.presencas[0]!.situacao === "PRESENTE").length;
        const proximo = t.encontros.find((e) => !e.canceladoEm && e.data >= hoje());
        return (
          <div key={t.id} className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
            <section className="painel xl:sticky xl:top-8 xl:order-2">
              <h2 className="text-xl font-extrabold">{t.nome}</h2>
              {t.descricao && <p className="mt-1 text-suave">{t.descricao}</p>}
              <dl className="lista mt-4 text-sm">
                <div className="flex justify-between gap-3 py-2"><dt className="text-fraco">Modalidade</dt><dd>{MODALIDADE[t.modalidade]}</dd></div>
                {t.cidade && <div className="flex justify-between gap-3 py-2"><dt className="text-fraco">Cidade</dt><dd>{[t.cidade, t.uf].filter(Boolean).join(", ")}</dd></div>}
                {t.instrutor && <div className="flex justify-between gap-3 py-2"><dt className="text-fraco">Professor</dt><dd className="text-right">{t.instrutor.nome}</dd></div>}
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-fraco">Sua presença</dt>
                  <dd>{chamadas.length ? `${presente} de ${plural(chamadas.length, "encontro", "encontros")}` : "Sem chamada ainda"}</dd>
                </div>
              </dl>
              <div className="mt-2">
                <Onde modalidade={t.modalidade === "ONLINE" ? "REMOTO" : "PRESENCIAL"} local={t.local} sala={t.sala} endereco={t.endereco} linkOnline={t.linkOnline} />
              </div>
            </section>
            <section aria-label="Encontros" className="painel">
              <h2 className="titulo-painel mb-3">Encontros</h2>
              {t.encontros.length === 0 && <p className="text-suave">As datas ainda não foram marcadas.</p>}
              <ol className="lista">
                {t.encontros.map((e) => {
                  const eProximo = e.id === proximo?.id;
                  const marcado = e.presencas[0]?.situacao;
                  return (
                    <li key={e.id} className="flex gap-4">
                      <BlocoData data={e.data} destaque={eProximo} apagado={!eProximo && e.data < hoje()} />
                      <div className="flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <p className={`font-semibold ${e.canceladoEm ? "text-fraco line-through" : ""}`}>{e.titulo || `Encontro ${e.ordem}`}</p>
                          {e.canceladoEm ? <span className="selo-perigo">Cancelado</span> : marcado ? <span className={SELO[marcado]}>{PRESENCA[marcado]}</span> : eProximo ? <span className="selo-roxo">{contagem(e.data)}</span> : null}
                        </div>
                        <p className="text-sm text-suave">
                          {dataLonga(e.data)}
                          {e.horaInicio && `, ${faixaHoraria(e.horaInicio, e.horaFim)}`}
                        </p>
                        {e.pauta && !e.canceladoEm && <p className="mt-1 text-sm text-fraco">{e.pauta}</p>}
                        {e.canceladoEm && e.motivoCancelamento && <p className="mt-1 text-sm text-fraco">Motivo: {e.motivoCancelamento}</p>}
                        {eProximo && <div className="mt-1"><Onde {...e} /></div>}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          </div>
        );
      })}
    </div>
  );
}
