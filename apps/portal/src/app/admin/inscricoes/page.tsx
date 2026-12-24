import Link from "next/link";
import { Search } from "lucide-react";
import { prisma, type Prisma } from "@funcode/db";
import { Paginacao } from "@/components/paginacao";
import { Avatar, Cabecalho, Vazio } from "@/components/pecas";
import { SeloPagamento } from "@/components/selo-pagamento";
import { reais } from "@/lib/dinheiro";
import { paginar, POR_PAGINA } from "@/lib/paginas";
import { faz, FORMA_PAGAMENTO, plural } from "@/lib/texto";
import { pagamento } from "@/server/configuracao";
import { exigirAdmin } from "@/server/guardas";
import { contarInscricoes, FILTROS_INSCRICAO, ondeInscricoes, type FiltroInscricao } from "@/server/inscricoes";

export const metadata = { title: "Inscrições" };

const ESTADO = {
  desligado: ["Pagamento desligado", "A compra não aparece para o aluno, e o servidor recusa qualquer pedido."],
  simulado: ["Pagamento de teste", "As cobranças são de mentira. Nenhum banco recebe nada."],
  asaas: ["Pagamento pelo Asaas", "As cobranças são de verdade. Devolução se faz no painel do Asaas."],
} as const;

export default async function Inscricoes({ searchParams }: { searchParams: Promise<{ q?: string; filtro?: string; pagina?: string }> }) {
  await exigirAdmin();
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const filtro = (params.filtro && Object.hasOwn(FILTROS_INSCRICAO, params.filtro) ? params.filtro : "todas") as FiltroInscricao;
  const contem = { contains: q, mode: "insensitive" as const };
  const where: Prisma.PaymentWhereInput = { AND: [ondeInscricoes(filtro), q ? { OR: [{ user: { nome: contem } }, { user: { email: contem } }, { inscricao: { cidade: contem } }, { inscricao: { turma: { nome: contem } } }] } : {}] };
  const [contas, total, soma] = await Promise.all([contarInscricoes(), prisma.payment.count({ where }), prisma.payment.aggregate({ _sum: { valorCentavos: true }, where: ondeInscricoes("pagas") })]);
  const pag = paginar(params.pagina, total);
  const lista = await prisma.payment.findMany({
    where,
    orderBy: [{ criadoEm: "desc" }, { id: "asc" }],
    skip: pag.pular,
    take: POR_PAGINA,
    include: { user: { select: { nome: true, email: true, membroTurmas: { select: { cohortId: true } } } }, inscricao: { include: { turma: { select: { id: true, nome: true } } } } },
  });
  const endereco = (f: string, pagina = 1) => `/admin/inscricoes?${new URLSearchParams({ ...(f !== "todas" && { filtro: f }), ...(q && { q }), ...(pagina > 1 && { pagina: String(pagina) }) })}`;
  const { modo, impedimento } = pagamento();
  const numeros = [
    { rotulo: "Confirmado", valor: reais(soma._sum.valorCentavos ?? 0), contexto: `${plural(contas.pagas, "inscrição paga", "inscrições pagas")}${modo === "simulado" ? ", de teste" : ""}`, filtro: "pagas" },
    { rotulo: "Aguardando", valor: contas.aguardando, contexto: "Cobranças abertas", filtro: "aguardando" },
    { rotulo: "Pagas sem vaga", valor: contas["sem-vaga"], contexto: contas["sem-vaga"] ? "Abra vaga e chame da fila" : "Todos com lugar", filtro: "sem-vaga", alerta: contas["sem-vaga"] > 0 },
    { rotulo: "Precisam da equipe", valor: contas.problema, contexto: contas.problema ? "Valor, dobro ou contestação" : "Nada pendente", filtro: "problema", alerta: contas.problema > 0 },
  ];

  return (
    <div className="space-y-5">
      <Cabecalho titulo="Inscrições" apoio={`${ESTADO[modo][0]}. ${ESTADO[modo][1]}`} />
      {impedimento && <p role="alert" className="rounded-xl border border-perigo bg-alto px-4 py-3">O modo pedido na configuração foi recusado. {impedimento}</p>}

      {contas.todas === 0 ? (
        <Vazio titulo="Nenhuma inscrição ainda" imagem="programando">
          <p>{modo === "desligado" ? "Enquanto o pagamento estiver desligado, a equipe libera o acesso em Pessoas e coloca o aluno na turma." : "Quando alguém fizer a inscrição pelo portal, ela aparece aqui com a situação do pagamento."}</p>
          <Link href="/admin/turmas/espera" className="link">Ver as listas de espera</Link>
        </Vazio>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {numeros.map((n) => (
              <div key={n.rotulo} className="painel relative !p-4 hover:bg-alto">
                <dt className="text-sm font-semibold text-suave"><Link href={endereco(n.filtro)} className="after:absolute after:inset-0">{n.rotulo}</Link></dt>
                <dd className={`mt-1 font-titulo text-[24px] font-extrabold leading-tight sm:text-[30px] ${n.alerta ? "text-alerta" : ""}`}>{n.valor}</dd>
                <dd className="mt-1 text-[13px] text-fraco">{n.contexto}</dd>
              </div>
            ))}
          </dl>

          <section aria-label="Lista de inscrições" className="painel !p-3 sm:!p-4">
            <form role="search" className="flex gap-2">
              {filtro !== "todas" && <input type="hidden" name="filtro" value={filtro} />}
              <input name="q" type="search" defaultValue={q} placeholder="Nome, e-mail, turma ou cidade" aria-label="Buscar inscrição" className="campo" />
              <button type="submit" className="btn-secundario"><Search aria-hidden="true" className="h-4 w-4" /><span className="sr-only sm:not-sr-only">Buscar</span></button>
            </form>
            <nav aria-label="Filtros" className="my-3 flex flex-wrap gap-1.5">
              {(Object.entries(FILTROS_INSCRICAO) as [FiltroInscricao, string][]).map(([f, rotulo]) => (
                <Link key={f} href={endereco(f)} aria-current={f === filtro ? "true" : undefined} className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold ${f === filtro ? "bg-lima text-noite" : "bg-chao text-suave hover:bg-alto"}`}>
                  {rotulo} <span className="tabular-nums opacity-80">{contas[f]}</span>
                </Link>
              ))}
            </nav>
            {lista.length === 0 ? (
              <p className="px-2 py-8 text-center text-suave">Nada neste filtro. <Link href="/admin/inscricoes" className="link min-h-0">Ver todas</Link></p>
            ) : (
              <table className="tabela">
                <thead><tr><th>Pessoa</th><th>Inscrição</th><th>Valor</th><th>Situação</th><th>Pedido</th></tr></thead>
                <tbody>
                  {lista.map((p) => {
                    const i = p.inscricao;
                    const semVaga = p.status === "PAGO" && !p.problema && !!i && (i.modalidade !== "ONLINE" || !!i.cohortId) && p.user.membroTurmas.length === 0;
                    return (
                      <tr key={p.id}>
                        <td>
                          <Link href={`/admin/inscricoes/${p.id}`} className="flex min-h-[44px] items-center gap-3 hover:underline">
                            <Avatar nome={p.user.nome} />
                            <span className="[overflow-wrap:anywhere] md:min-w-[200px]">
                              <span className="block font-semibold">{p.user.nome}</span>
                              <span className="block text-[13px] text-fraco">{p.user.email}</span>
                            </span>
                          </Link>
                        </td>
                        <td data-l="Inscrição">
                          {i?.modalidade === "ONLINE" ? "Só online" : "Presencial e online"}
                          {i?.turma && <span className="block text-[13px] text-fraco">{i.turma.nome}</span>}
                        </td>
                        <td data-l="Valor" className="whitespace-nowrap tabular-nums">{reais(p.valorCentavos)}<span className="block text-[13px] text-fraco">{FORMA_PAGAMENTO[p.formaPagamento ?? ""]}</span></td>
                        <td data-l="Situação"><span className="flex flex-wrap gap-1"><SeloPagamento status={p.status} />{semVaga && <span className="selo-alerta">Sem vaga</span>}{p.problema && <span className="selo-perigo">Conferir</span>}</span></td>
                        <td data-l="Pedido" className="whitespace-nowrap text-suave">{faz(p.criadoEm)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            <Paginacao {...pag} total={total} endereco={(n) => endereco(filtro, n)} />
          </section>
        </>
      )}
    </div>
  );
}
