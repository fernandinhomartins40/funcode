import Link from "next/link";
import { Download, Search, UserPlus } from "lucide-react";
import { prisma, type Prisma } from "@funcode/db";
import { FormAcao } from "@/components/form-acao";
import { Avatar, Barra, Cabecalho } from "@/components/pecas";
import { faz, PAPEL, plural } from "@/lib/texto";
import { criarPessoa } from "@/server/acoes-admin";
import { exigirAdmin } from "@/server/guardas";
import { comAcesso, FILTROS, licoesDoCurso, ondePessoas, type Filtro } from "@/server/painel";

export const metadata = { title: "Pessoas" };

export default async function Pessoas({ searchParams }: { searchParams: Promise<{ q?: string; filtro?: string }> }) {
  await exigirAdmin();
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const filtro = (params.filtro && params.filtro in FILTROS ? params.filtro : "todos") as Filtro;
  const contem = { contains: q, mode: "insensitive" as const };
  const where: Prisma.UserWhereInput = { AND: [ondePessoas(filtro), q ? { OR: [{ nome: contem }, { email: contem }] } : {}] };
  // ponytail: sem paginação; entra quando passar de 100 contas.
  const [pessoas, total, ativos, licoes] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { criadoEm: "desc" },
      take: 100,
      include: {
        membroTurmas: { select: { cohort: { select: { nome: true } } } },
        matriculas: { select: { _count: { select: { progressos: { where: { status: "CONCLUIDA", lesson: { arquivada: false, module: { extra: false } } } } } } } },
      },
    }),
    prisma.user.count({ where }),
    prisma.user.findMany({ where: comAcesso(), select: { id: true } }),
    licoesDoCurso(),
  ]);
  const comCurso = new Set(ativos.map((a) => a.id));
  const endereco = (f: string) => `/admin/alunos?${new URLSearchParams({ ...(f !== "todos" && { filtro: f }), ...(q && { q }) })}`;

  return (
    <div className="space-y-5">
      <Cabecalho titulo="Pessoas" apoio={`${plural(total, "conta", "contas")}${filtro !== "todos" || q ? " neste filtro" : ""}`}>
        <a href="/admin/relatorios/alunos.csv" className="btn-secundario">
          <Download aria-hidden="true" className="h-4 w-4" /> CSV
        </a>
      </Cabecalho>

      <details id="nova" className="painel group !py-2">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 font-titulo font-bold [&::-webkit-details-marker]:hidden">
          <UserPlus aria-hidden="true" className="h-5 w-5 text-lima" /> Criar conta
          <span aria-hidden="true" className="ml-auto text-2xl text-fraco group-open:rotate-45">+</span>
        </summary>
        <div className="pb-3 pt-2">
          <p className="mb-3 text-sm text-fraco">A senha provisória aparece uma vez, depois de criar.</p>
          <FormAcao acao={criarPessoa} botao="Criar conta">
            <div className="grid gap-3 md:grid-cols-[1.2fr_1.2fr_.6fr]">
              <div><label htmlFor="nome" className="rotulo">Nome</label><input id="nome" name="nome" required minLength={3} className="campo" /></div>
              <div><label htmlFor="email" className="rotulo">E-mail</label><input id="email" name="email" type="email" required className="campo" /></div>
              <div>
                <label htmlFor="papel" className="rotulo">Papel</label>
                <select id="papel" name="papel" className="campo">
                  <option value="ALUNO">Aluno</option>
                  <option value="INSTRUTOR">Instrutor</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </div>
            </div>
          </FormAcao>
        </div>
      </details>

      <section aria-label="Lista de pessoas" className="painel !p-3 sm:!p-4">
        <form role="search" className="flex gap-2">
          {filtro !== "todos" && <input type="hidden" name="filtro" value={filtro} />}
          <input name="q" type="search" defaultValue={q} placeholder="Nome ou e-mail" aria-label="Buscar por nome ou e-mail" className="campo" />
          <button type="submit" className="btn-secundario">
            <Search aria-hidden="true" className="h-4 w-4" />
            <span className="sr-only sm:not-sr-only">Buscar</span>
          </button>
        </form>
        <nav aria-label="Filtros" className="my-3 flex flex-wrap gap-1.5">
          {Object.entries(FILTROS)
            .filter(([f]) => f !== "parados" || licoes > 0)
            .map(([f, rotulo]) => (
              <Link
                key={f}
                href={endereco(f)}
                aria-current={f === filtro ? "true" : undefined}
                className={`inline-flex min-h-[40px] items-center rounded-full px-3.5 text-sm font-semibold ${f === filtro ? "bg-lima text-noite" : "bg-chao text-suave hover:bg-alto"}`}
              >
                {rotulo}
              </Link>
            ))}
        </nav>
        {pessoas.length === 0 ? (
          <p className="px-2 py-8 text-center text-suave">
            Ninguém neste filtro. <Link href="/admin/alunos" className="link min-h-0">Ver todos</Link>
          </p>
        ) : (
          <table className="tabela">
            <thead>
              <tr><th>Pessoa</th><th>Acesso</th><th>Turma</th><th>Lições</th><th>Último acesso</th></tr>
            </thead>
            <tbody>
              {pessoas.map((p) => {
                const feitas = p.matriculas.reduce((s, m) => s + m._count.progressos, 0);
                return (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/admin/alunos/${p.id}`} className="flex min-h-[44px] items-center gap-3 hover:underline">
                        <Avatar nome={p.nome} />
                        <span>
                          <span className="block font-semibold">{p.nome}</span>
                          <span className="block break-all text-[13px] text-fraco">{p.email}</span>
                        </span>
                      </Link>
                    </td>
                    <td data-l="Acesso">
                      {p.situacao === "SUSPENSO" ? <span className="selo-perigo">Suspenso</span>
                        : p.papel !== "ALUNO" ? <span className="selo-roxo">{PAPEL[p.papel]}</span>
                        : comCurso.has(p.id) ? <span className="selo">Com acesso</span>
                        : <span className="selo-alerta">Sem acesso</span>}
                    </td>
                    <td data-l="Turma">{p.membroTurmas.map((m) => m.cohort.nome).join(", ") || <span className="text-fraco">Sem turma</span>}</td>
                    <td data-l="Lições">
                      {p.papel === "ALUNO" && licoes > 0 ? (
                        <span className="inline-flex items-center gap-2">
                          <span className="w-12 text-right tabular-nums md:text-left">{feitas}/{licoes}</span>
                          <span className="w-20"><Barra valor={feitas} total={licoes} rotulo={`Lições de ${p.nome}`} className="h-1.5" /></span>
                        </span>
                      ) : (
                        <span className="text-fraco">Não se aplica</span>
                      )}
                    </td>
                    <td data-l="Último acesso" className={p.ultimoAcessoEm ? "" : "text-fraco"}>{faz(p.ultimoAcessoEm)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {total > 100 && <p className="dica px-2">Mostrando as 100 mais recentes. Use a busca para achar as outras.</p>}
      </section>
    </div>
  );
}
