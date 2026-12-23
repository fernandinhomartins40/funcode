import Link from "next/link";
import { Download, Search, UserPlus } from "lucide-react";
import { prisma, type Prisma } from "@funcode/db";
import { SenhaProvisoria, SuspenderOuReativar } from "@/components/acoes-pessoa";
import { Dialogo } from "@/components/dialogo";
import { FormAcao } from "@/components/form-acao";
import { Paginacao } from "@/components/paginacao";
import { Avatar, Barra, Cabecalho } from "@/components/pecas";
import { paginar, POR_PAGINA } from "@/lib/paginas";
import { faz, PAPEL, plural } from "@/lib/texto";
import { criarPessoa, liberarAcesso } from "@/server/acoes-admin";
import { exigirAdmin } from "@/server/guardas";
import { comAcesso, FILTROS, licoesDoCurso, ondePessoas, type Filtro } from "@/server/painel";

export const metadata = { title: "Pessoas" };

export default async function Pessoas({ searchParams }: { searchParams: Promise<{ q?: string; filtro?: string; pagina?: string }> }) {
  const eu = await exigirAdmin();
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const filtro = (params.filtro && params.filtro in FILTROS ? params.filtro : "todos") as Filtro;
  const contem = { contains: q, mode: "insensitive" as const };
  const where: Prisma.UserWhereInput = { AND: [ondePessoas(filtro), q ? { OR: [{ nome: contem }, { email: contem }] } : {}] };
  const total = await prisma.user.count({ where });
  const pag = paginar(params.pagina, total);
  const [pessoas, ativos, licoes, cursos] = await Promise.all([
    prisma.user.findMany({
      where,
      // O id desempata: sem ele, contas criadas no mesmo instante trocam de página.
      orderBy: [{ criadoEm: "desc" }, { id: "asc" }],
      skip: pag.pular,
      take: POR_PAGINA,
      include: {
        membroTurmas: { select: { cohort: { select: { nome: true } } } },
        matriculas: { select: { _count: { select: { progressos: { where: { status: "CONCLUIDA", lesson: { arquivada: false, module: { extra: false } } } } } } } },
      },
    }),
    prisma.user.findMany({ where: comAcesso(), select: { id: true } }),
    licoesDoCurso(),
    prisma.course.findMany({ orderBy: { ordem: "asc" }, select: { id: true, titulo: true } }),
  ]);
  const comCurso = new Set(ativos.map((a) => a.id));
  // Trocar de filtro ou buscar volta para a primeira página.
  const endereco = (f: string, pagina = 1) => `/admin/alunos?${new URLSearchParams({ ...(f !== "todos" && { filtro: f }), ...(q && { q }), ...(pagina > 1 && { pagina: String(pagina) }) })}`;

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
              <tr><th>Pessoa</th><th>Acesso</th><th>Turma</th><th>Lições</th><th>Último acesso</th><th><span className="sr-only">Ações</span></th></tr>
            </thead>
            <tbody>
              {pessoas.map((p) => {
                const feitas = p.matriculas.reduce((s, m) => s + m._count.progressos, 0);
                return (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/admin/alunos/${p.id}`} className="flex min-h-[44px] items-center gap-3 hover:underline">
                        <Avatar nome={p.nome} />
                        <span className="[overflow-wrap:anywhere] md:min-w-[215px]">
                          <span className="block font-semibold">{p.nome}</span>
                          <span className="block text-[13px] text-fraco">{p.email}</span>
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
                          <span className="w-20 xl:w-16"><Barra valor={feitas} total={licoes} rotulo={`Lições de ${p.nome}`} className="h-1.5" /></span>
                        </span>
                      ) : (
                        <span className="text-fraco">Não se aplica</span>
                      )}
                    </td>
                    <td data-l="Último acesso" className={p.ultimoAcessoEm ? "" : "text-fraco"}>{faz(p.ultimoAcessoEm)}</td>
                    <td className="md:text-right">
                      <Dialogo rotulo="Ações" nomeAcessivel={`Ações para ${p.nome}`} titulo={p.nome} classeBotao="btn-secundario text-sm max-md:w-full">
                        <p className="break-all text-sm text-fraco">{p.email}</p>
                        <div className="grid gap-2">
                          <Link href={`/admin/alunos/${p.id}`} className="btn-secundario">Abrir a ficha</Link>
                          {p.papel === "ALUNO" && p.situacao === "ATIVO" && !comCurso.has(p.id) && cursos[0] && (
                            <FormAcao acao={liberarAcesso} botao="Liberar o curso por 1 ano" classeBotao="btn-primario w-full">
                              <input type="hidden" name="id" value={p.id} />
                              <input type="hidden" name="courseId" value={cursos[0].id} />
                            </FormAcao>
                          )}
                          {p.id !== eu.id && (
                            <>
                              <SenhaProvisoria pessoa={p} />
                              <SuspenderOuReativar pessoa={p} classeBotao={p.situacao === "SUSPENSO" ? "btn-secundario" : "btn-perigo"} />
                            </>
                          )}
                        </div>
                      </Dialogo>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <Paginacao {...pag} total={total} endereco={(n) => endereco(filtro, n)} />
      </section>
    </div>
  );
}
