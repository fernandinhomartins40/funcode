import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { prisma } from "@funcode/db";
import { Aviso } from "@/components/aviso";
import { Barra, BlocoData, Cabecalho, Onde, Vazio } from "@/components/pecas";
import { dataLonga, faixaHoraria } from "@/lib/datas";
import { contagem, hoje, MODALIDADE, plural, SITUACAO_TURMA } from "@/lib/texto";
import { exigirInstrutor } from "@/server/guardas";

export const metadata = { title: "Professor" };

export default async function InicioDoProfessor({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const eu = await exigirInstrutor();
  const [turmas, encontros] = await Promise.all([
    prisma.cohort.findMany({ where: { instrutorId: eu.id }, orderBy: [{ inicioEm: "desc" }, { nome: "asc" }], include: { _count: { select: { membros: true, encontros: true } } } }),
    prisma.cohortMeeting.findMany({
      where: { cohort: { instrutorId: eu.id }, canceladoEm: null, data: { gte: hoje() } },
      orderBy: [{ data: "asc" }, { horaInicio: "asc" }],
      take: 4,
      include: { cohort: { select: { id: true, nome: true, _count: { select: { membros: true } } } } },
    }),
  ]);
  const [proximo, ...depois] = encontros;
  return (
    <div className="space-y-5">
      {(await searchParams).erro && <Aviso>Sua conta não tem acesso àquela área.</Aviso>}
      <Cabecalho titulo="Minhas turmas" apoio={turmas.length ? plural(turmas.length, "turma com você", "turmas com você") : undefined} />

      {turmas.length === 0 && (
        <Vazio titulo="Nenhuma turma está sob a sua responsabilidade" imagem="boas-vindas">
          <p>Quando o administrador indicar você como professor de uma turma, ela aparece aqui com os encontros e a chamada.</p>
        </Vazio>
      )}

      {proximo && (
        <section aria-labelledby="proximo" className="rounded-[22px] bg-roxo p-5 text-white sm:p-7">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <BlocoData data={proximo.data} destaque />
            <div className="flex-1 basis-56">
              <h2 id="proximo" className="text-2xl font-extrabold">{contagem(proximo.data)}: {proximo.cohort.nome}</h2>
              <p className="text-[#efeaff]">
                {proximo.titulo || `Encontro ${proximo.ordem}`}, {dataLonga(proximo.data)}
                {proximo.horaInicio && `, ${faixaHoraria(proximo.horaInicio, proximo.horaFim)}`}. {plural(proximo.cohort._count.membros, "aluno", "alunos")}.
              </p>
            </div>
            <Link href={`/professor/turmas/${proximo.cohort.id}`} className="btn-primario">
              <ClipboardCheck aria-hidden="true" className="h-4 w-4" /> Abrir chamada
            </Link>
          </div>
        </section>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        {turmas.length > 0 && (
          <section aria-label="Turmas" className="painel">
            <h2 className="titulo-painel mb-3">Turmas</h2>
            <ul className="lista">
              {turmas.map((t) => (
                <li key={t.id}>
                  <Link href={`/professor/turmas/${t.id}`} className="grid items-center gap-x-5 gap-y-2 rounded-xl hover:bg-alto/50 sm:grid-cols-[minmax(0,1fr)_180px]">
                    <span>
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-titulo text-lg font-bold">{t.nome}</span>
                        <span className="selo">{SITUACAO_TURMA[t.situacao]}</span>
                      </span>
                      <span className="text-sm text-fraco">{MODALIDADE[t.modalidade]}, {plural(t._count.encontros, "encontro", "encontros")}</span>
                    </span>
                    <span>
                      <span className="mb-1 block text-sm text-suave">{t.vagas ? `${t._count.membros} de ${t.vagas} vagas` : plural(t._count.membros, "aluno", "alunos")}</span>
                      {t.vagas && <Barra valor={t._count.membros} total={t.vagas} rotulo={`Vagas ocupadas em ${t.nome}`} className="h-1.5" />}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {depois.length > 0 && (
          <section className="painel">
            <h2 className="titulo-painel mb-3">Depois</h2>
            <ul className="lista">
              {depois.map((e) => (
                <li key={e.id} className="flex gap-3">
                  <BlocoData data={e.data} />
                  <div>
                    <p className="font-semibold">{e.cohort.nome}</p>
                    <p className="text-sm text-suave">{[contagem(e.data), faixaHoraria(e.horaInicio, e.horaFim)].filter(Boolean).join(", ")}</p>
                    <Onde {...e} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
