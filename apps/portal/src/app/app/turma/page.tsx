import Link from "next/link";
import { prisma } from "@funcode/db";
import { EntrarNaFilaDaCidade, EntrarNaFilaDaTurma } from "@/components/entrar-na-fila";
import { ListaEncontros } from "@/components/lista-encontros";
import { MeusLugares } from "@/components/meus-lugares";
import { Cabecalho, Onde, Vazio } from "@/components/pecas";
import { dataCurta } from "@/lib/datas";
import { MODALIDADE, plural, PRESENCA } from "@/lib/texto";
import { acessoDoAluno } from "@/server/acesso";
import { aulasDoAluno } from "@/server/aula";
import { compraLigada } from "@/server/configuracao";
import { exigirSessao } from "@/server/guardas";
import { filasDoAluno, turmasAbertas } from "@/server/turmas";

export const metadata = { title: "Turma" };

const SELO = { PRESENTE: "selo-lima", FALTA: "selo-perigo", JUSTIFICADA: "selo-alerta" } as const;

export default async function MinhaTurma() {
  const eu = await exigirSessao();
  if (eu.situacao === "SUSPENSO") {
    return (
      <div className="space-y-5">
        <Cabecalho titulo="Turma" />
        <Vazio titulo="Seu acesso está suspenso" imagem="pensativo">
          <p>Seu lugar e o seu progresso continuam guardados. As datas e a sala voltam a aparecer quando a equipe do Fun Code reativar a conta.</p>
        </Vazio>
      </div>
    );
  }
  const [turmas, lugares, aulas] = await Promise.all([
    prisma.cohort.findMany({
      where: { membros: { some: { userId: eu.id } } },
      include: {
        instrutor: { select: { nome: true } },
        // Só a presença de quem está vendo: nada dos colegas.
        encontros: { orderBy: { data: "asc" }, include: { presencas: { where: { userId: eu.id } } } },
      },
    }),
    filasDoAluno(eu.id),
    aulasDoAluno(eu.id),
  ]);
  // Quem não tem turma vê o que está aberto e pode entrar numa fila. A equipe não entra.
  const procura = turmas.length === 0 && eu.papel === "ALUNO";
  const abertas = procura ? await turmasAbertas(eu.id) : [];
  // Quem já tem acesso não compra de novo: a equipe coloca na turma.
  const comprar = procura && compraLigada() && (await acessoDoAluno(eu.id)).porCurso.size === 0;
  const naFila = new Set(lugares.map((l) => l.fila));

  return (
    <div className="space-y-5">
      <Cabecalho titulo="Turma" />
      {turmas.length === 0 && !lugares.length && (
        <Vazio titulo="Você ainda não está em uma turma" imagem="boas-vindas">
          <p>{procura ? comprar ? "Escolha uma turma com vaga e faça a inscrição. Se ela estiver lotada, ou se a sua cidade ainda não tiver uma, entre na lista de espera." : "A equipe inclui você na turma. Se ela estiver lotada, ou se a sua cidade ainda não tiver uma, entre na lista de espera abaixo." : "Quando a equipe colocar você em uma turma, as datas e o local aparecem aqui."}</p>
        </Vazio>
      )}
      <MeusLugares lugares={lugares} />

      {procura && (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <section className="painel">
            <h2 className="titulo-painel mb-3">Turmas com inscrições abertas</h2>
            {abertas.length === 0 ? (
              <p className="text-suave">Nenhuma turma aberta agora. Deixe a sua cidade para entrar na lista.</p>
            ) : (
              <ul className="lista">
                {abertas.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex-1 basis-56">
                      <p className="font-titulo text-lg font-bold">{t.nome}</p>
                      <p className="text-sm text-suave">
                        {[MODALIDADE[t.modalidade], t.modalidade !== "ONLINE" && t.cidade ? [t.cidade, t.uf].filter(Boolean).join(", ") : null, t.inicioEm ? `começa em ${dataCurta(t.inicioEm)}` : null].filter(Boolean).join(" · ")}
                      </p>
                      <p className="mt-1">{t.lotada ? <span className="selo-alerta">Lotada</span> : <span className="selo">Com vaga</span>}</p>
                    </div>
                    {naFila.has(t.id) ? (
                      <span className="selo-lima">Você está na lista</span>
                    ) : t.lotada ? (
                      <EntrarNaFilaDaTurma cohortId={t.id} nome={t.nome} />
                    ) : comprar ? (
                      <Link href={`/app/inscricao?turma=${t.id}`} className="btn-primario">Fazer a inscrição</Link>
                    ) : (
                      <p className="max-w-[220px] text-sm text-fraco">Quem inclui você é a equipe do Fun Code.</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="painel">
            <h2 className="titulo-painel">Não tem turma na sua cidade?</h2>
            <p className="mb-4 mt-1 text-sm text-fraco">Deixe a cidade. A procura mostra à equipe onde abrir a próxima turma. Não há cobrança nem compromisso.</p>
            <EntrarNaFilaDaCidade />
          </section>
        </div>
      )}

      {turmas.map((t) => {
        const chamadas = t.encontros.filter((e) => e.presencas[0] && !e.canceladoEm);
        const presente = chamadas.filter((e) => e.presencas[0]!.situacao === "PRESENTE").length;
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
              {t.encontros.length === 0 ? (
                <p className="text-suave">As datas ainda não foram marcadas.</p>
              ) : (
                <ListaEncontros
                  encontros={t.encontros}
                  selo={(e) => (e.presencas[0] ? <span className={SELO[e.presencas[0].situacao]}>{PRESENCA[e.presencas[0].situacao]}</span> : null)}
                  acao={(e) => {
                    const aula = aulas.find((a) => a.encontroId === e.id);
                    return aula ? (
                      <Link href={`/app/aula/${e.id}`} className={`${aula.aoVivo ? "btn-primario" : "btn-secundario"} mt-2 min-h-[40px] px-4 text-sm`}>
                        {aula.aoVivo ? "Entrar na aula" : "Ver o resumo da aula"}
                      </Link>
                    ) : null;
                  }}
                />
              )}
            </section>
          </div>
        );
      })}
    </div>
  );
}
