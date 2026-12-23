import Link from "next/link";
import { ChevronRight, Hourglass, Plus } from "lucide-react";
import { prisma } from "@funcode/db";
import { Barra, Cabecalho, Vazio } from "@/components/pecas";
import { dataCurta } from "@/lib/datas";
import { hoje, MODALIDADE, plural, SITUACAO_TURMA } from "@/lib/texto";
import { exigirAdmin } from "@/server/guardas";

export const metadata = { title: "Turmas" };

type ComLugar = { modalidade: string; cidade: string | null; uf: string | null };
/** Cabeçalho do grupo: a cidade das presenciais e híbridas; as online juntas. */
const lugar = (t: ComLugar) => (t.modalidade === "ONLINE" ? "Online" : t.cidade ? [t.cidade, t.uf].filter(Boolean).join(", ") : "Sem cidade informada");

export default async function Turmas({ searchParams }: { searchParams: Promise<{ situacao?: string }> }) {
  await exigirAdmin();
  const pedida = (await searchParams).situacao;
  const todas = await prisma.cohort.findMany({
    orderBy: [{ inicioEm: "desc" }, { criadoEm: "desc" }],
    include: {
      instrutor: { select: { nome: true } },
      encontros: { where: { canceladoEm: null, data: { gte: hoje() } }, orderBy: { data: "asc" }, take: 1 },
      _count: { select: { membros: true, encontros: true } },
    },
  });
  const naFila = new Map(
    (await prisma.inscricao.groupBy({ by: ["fila"], where: { listaDeEspera: true, fila: { not: null } }, _count: { _all: true } })).map((g) => [g.fila!, g._count._all]),
  );
  const esperando = [...naFila.values()].reduce((s, n) => s + n, 0);
  const turmas = pedida && pedida in SITUACAO_TURMA ? todas.filter((t) => t.situacao === pedida) : todas;
  const filtros = [["", "Todas", todas.length] as const, ...Object.entries(SITUACAO_TURMA).map(([v, r]) => [v, r, todas.filter((t) => t.situacao === v).length] as const).filter(([, , n]) => n > 0)];

  const grupos = [...new Set(turmas.map(lugar))].sort((a, b) => Number(a === "Online") - Number(b === "Online") || a.localeCompare(b, "pt-BR"));

  return (
    <div className="space-y-5">
      <Cabecalho titulo="Turmas" apoio={plural(todas.length, "turma cadastrada", "turmas cadastradas")}>
        <Link href="/admin/turmas/nova" className="btn-primario">
          <Plus aria-hidden="true" className="h-4 w-4" /> Nova turma
        </Link>
        <Link href="/admin/turmas/espera" className="btn-secundario">
          <Hourglass aria-hidden="true" className="h-4 w-4" /> Lista de espera
          {esperando > 0 && <span className="rounded-full bg-lima px-2 text-[13px] text-noite">{esperando}</span>}
        </Link>
      </Cabecalho>
      {todas.length === 0 ? (
        <Vazio titulo="Nenhuma turma ainda" imagem="boas-vindas">
          <p>Crie a turma, gere os encontros e inclua os alunos pelo e-mail.</p>
          <Link href="/admin/turmas/nova" className="btn-primario">Criar a primeira turma</Link>
        </Vazio>
      ) : (
        <>
          <nav aria-label="Filtros" className="flex flex-wrap gap-1.5">
            {filtros.map(([v, r, n]) => (
              <Link key={v} href={v ? `/admin/turmas?situacao=${v}` : "/admin/turmas"} aria-current={(pedida ?? "") === v ? "true" : undefined} className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-3.5 text-sm font-semibold ${(pedida ?? "") === v ? "bg-lima text-noite" : "bg-painel text-suave hover:bg-alto"}`}>
                {r} <span className="tabular-nums opacity-80">{n}</span>
              </Link>
            ))}
          </nav>
          {turmas.length === 0 && <p className="painel text-suave">Nenhuma turma nesta situação.</p>}
          {grupos.map((g) => (
          <section key={g} aria-label={g}>
          <h2 className="mb-2 flex items-baseline gap-2 px-1 text-lg font-bold">
            {g}
            <span className="font-corpo text-sm font-normal text-fraco">{plural(turmas.filter((t) => lugar(t) === g).length, "turma", "turmas")}</span>
          </h2>
          <ul className="painel lista">
            {turmas.filter((t) => lugar(t) === g).map((t) => (
              <li key={t.id}>
                <Link href={`/admin/turmas/${t.id}`} className="grid items-center gap-x-5 gap-y-2 rounded-xl py-1 hover:bg-alto/50 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_20px]">
                  <span>
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-titulo text-lg font-bold">{t.nome}</span>
                      <span className={t.situacao === "EM_ANDAMENTO" ? "selo-roxo" : t.situacao === "INSCRICOES_ABERTAS" ? "selo-lima" : "selo"}>{SITUACAO_TURMA[t.situacao]}</span>
                    </span>
                    <span className="block text-sm text-fraco">{[MODALIDADE[t.modalidade], t.instrutor?.nome ?? "sem professor"].join(", ")}</span>
                    {naFila.has(t.id) && <span className="selo-alerta mt-1">{naFila.get(t.id)} na lista de espera</span>}
                  </span>
                  <span>
                    <span className="mb-1 block text-sm text-suave">{t.vagas ? `${t._count.membros} de ${t.vagas} vagas` : `${plural(t._count.membros, "aluno", "alunos")}, sem limite`}</span>
                    {t.vagas && <Barra valor={t._count.membros} total={t.vagas} rotulo={`Vagas ocupadas em ${t.nome}`} className="h-1.5" />}
                  </span>
                  <span className="text-sm">
                    <span className="block text-fraco">{t.encontros[0] ? "Próximo encontro" : "Encontros"}</span>
                    {t.encontros[0] ? dataCurta(t.encontros[0].data) : t._count.encontros ? "Todos já passaram" : "Sem datas"}
                  </span>
                  <ChevronRight aria-hidden="true" className="hidden h-5 w-5 text-fraco md:block" />
                </Link>
              </li>
            ))}
          </ul>
          </section>
          ))}
        </>
      )}
    </div>
  );
}
