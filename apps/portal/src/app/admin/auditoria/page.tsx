import Link from "next/link";
import { Search } from "lucide-react";
import { prisma, type Prisma } from "@funcode/db";
import { Cabecalho } from "@/components/pecas";
import { horaCheia, nomeDaAcao } from "@/lib/texto";
import { exigirAdmin } from "@/server/guardas";

export const metadata = { title: "Histórico" };

const TIPOS = { "": "Tudo", conta: "Contas", acesso: "Acesso", turma: "Turmas", pagamento: "Pagamentos", curso: "Curso", aviso: "Avisos" } as const;

export default async function Historico({ searchParams }: { searchParams: Promise<{ q?: string; tipo?: string }> }) {
  await exigirAdmin();
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const tipo = params.tipo && params.tipo in TIPOS ? params.tipo : "";
  const contem = { contains: q, mode: "insensitive" as const };
  const where: Prisma.AdminAuditLogWhereInput = {
    ...(tipo && { acao: { startsWith: `${tipo}.` } }),
    ...(q && { OR: [{ resumo: contem }, { atorNome: contem }] }),
  };
  // ponytail: os 100 mais recentes do filtro; páginas quando fizer falta.
  const registros = await prisma.adminAuditLog.findMany({ where, orderBy: { criadoEm: "desc" }, take: 100 });
  return (
    <div className="space-y-5">
      <Cabecalho titulo="Histórico" apoio="O que a equipe e o pagamento mudaram no portal." />
      <section aria-label="Registros" className="painel !p-3 sm:!p-4">
        <form role="search" className="flex gap-2">
          {tipo && <input type="hidden" name="tipo" value={tipo} />}
          <input name="q" type="search" defaultValue={q} placeholder="Quem fez ou o quê" aria-label="Buscar no histórico" className="campo" />
          <button type="submit" className="btn-secundario">
            <Search aria-hidden="true" className="h-4 w-4" />
            <span className="sr-only sm:not-sr-only">Buscar</span>
          </button>
        </form>
        <nav aria-label="Filtros" className="my-3 flex flex-wrap gap-1.5">
          {Object.entries(TIPOS).map(([v, r]) => (
            <Link key={v} href={`/admin/auditoria?${new URLSearchParams({ ...(v && { tipo: v }), ...(q && { q }) })}`} aria-current={v === tipo ? "true" : undefined} className={`inline-flex min-h-[40px] items-center rounded-full px-3.5 text-sm font-semibold ${v === tipo ? "bg-lima text-noite" : "bg-chao text-suave hover:bg-alto"}`}>
              {r}
            </Link>
          ))}
        </nav>
        {registros.length === 0 ? (
          <p className="px-2 py-8 text-center text-suave">{q || tipo ? "Nada encontrado neste filtro." : "Nada registrado ainda."}</p>
        ) : (
          <table className="tabela">
            <thead><tr><th>O quê</th><th>Detalhe</th><th>Quem</th><th>Quando</th></tr></thead>
            <tbody>
              {registros.map((r) => (
                <tr key={r.id}>
                  <td className="font-semibold">{nomeDaAcao(r.acao)}</td>
                  <td data-l="Detalhe" className="break-words text-suave">{r.resumo}</td>
                  <td data-l="Quem">{r.atorNome}</td>
                  <td data-l="Quando" className="whitespace-nowrap text-fraco">{horaCheia.format(r.criadoEm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
