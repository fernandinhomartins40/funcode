import Link from "next/link";
import { notFound } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import { prisma } from "@funcode/db";
import { FormAcao } from "@/components/form-acao";
import { Avatar, Cabecalho } from "@/components/pecas";
import { SeloPagamento } from "@/components/selo-pagamento";
import { dataCurta } from "@/lib/datas";
import { reais } from "@/lib/dinheiro";
import { ACAO, FORMA_PAGAMENTO, horaCheia, MODALIDADE, NO_PROVEDOR, PROBLEMA } from "@/lib/texto";
import { conferirAgora } from "@/server/acoes-pagamento";
import { pagamento } from "@/server/configuracao";
import { exigirAdmin } from "@/server/guardas";

export const metadata = { title: "Inscrição" };

export default async function InscricaoNoAdmin({ params }: { params: Promise<{ id: string }> }) {
  await exigirAdmin();
  const { id } = await params;
  const [p, historico] = await Promise.all([
    prisma.payment.findFirst({
      where: { id, provedor: { not: null } },
      include: { user: { select: { id: true, nome: true, email: true, telefone: true, membroTurmas: { select: { cohort: { select: { id: true, nome: true } } } } } }, inscricao: { include: { turma: { select: { id: true, nome: true } } } }, assinatura: { select: { status: true, cicloFimEm: true } } },
    }),
    prisma.adminAuditLog.findMany({ where: { entidade: "Payment", entidadeId: id }, orderBy: [{ criadoEm: "desc" }, { id: "desc" }], take: 50 }),
  ]);
  if (!p) notFound();
  const i = p.inscricao;
  const minhas = p.user.membroTurmas.map((m) => m.cohort);
  const semVaga = p.status === "PAGO" && !p.problema && !!i && (i.modalidade !== "ONLINE" || !!i.cohortId) && minhas.length === 0;
  const reservada = !!i?.reservaAte && i.reservaAte > new Date();
  const grupos: [string, [string, React.ReactNode][]][] = [
    ["Pagamento", [
      ["Valor", reais(p.valorCentavos)],
      ["Forma", FORMA_PAGAMENTO[p.formaPagamento ?? ""] ?? "Não informada"],
      ["Vence em", dataCurta(p.vencimentoEm)],
      ["Pago em", p.pagoEm ? horaCheia.format(p.pagoEm) : "Ainda não"],
      ...(p.estornadoEm ? [["Devolvido em", horaCheia.format(p.estornadoEm)] as [string, string]] : []),
      ["Provedor", p.provedor === "simulado" ? "De teste" : "Asaas"],
      ["Situação no provedor", p.situacaoProvedor ? (NO_PROVEDOR[p.situacaoProvedor] ?? p.situacaoProvedor) : "Não conferida"],
      ["Última conferência", p.conferidoEm ? horaCheia.format(p.conferidoEm) : "Nenhuma"],
    ]],
    ["Inscrição", [
      ["Modalidade", i ? (i.modalidade === "ONLINE" ? "Só online" : MODALIDADE[i.modalidade]) : p.descricao],
      ["Cidade", i?.cidade ?? "Não se aplica"],
      ["Turma pedida", i?.turma ? <Link href={`/admin/turmas/${i.turma.id}/alunos`} className="link min-h-0">{i.turma.nome}</Link> : "Sem turma"],
      ["Lugar", minhas.length ? `Na turma ${minhas.map((t) => t.nome).join(", ")}` : i?.listaDeEspera ? "Na lista de espera" : reservada ? `Vaga guardada até ${horaCheia.format(i!.reservaAte!)}` : "Nenhum"],
      ["Acesso", p.assinatura?.cicloFimEm ? (p.assinatura.status === "ATIVA" ? `Até ${dataCurta(p.assinatura.cicloFimEm)}` : p.assinatura.status === "SUSPENSA" ? "Parado" : "Encerrado") : "Não liberado"],
      ["18 anos", i ? `Confirmado em ${horaCheia.format(i.maioridadeConfirmadaEm)}` : "Sem registro"],
      ["Aceite", i ? `${horaCheia.format(i.aceiteEm)}${i.aceiteVersao ? `, versão ${i.aceiteVersao}` : ""}` : "Sem registro"],
    ]],
  ];

  return (
    <div className="space-y-5">
      <Cabecalho titulo="Inscrição" voltar={{ href: "/admin/inscricoes", rotulo: "Inscrições" }} />
      <section aria-label="Resumo" className="painel flex flex-wrap items-center gap-4">
        <Avatar nome={p.user.nome} className="h-14 w-14 text-lg" />
        <div className="flex-1 basis-56">
          <h2 className="text-xl font-extrabold">{p.user.nome}</h2>
          <p className="text-sm text-suave [overflow-wrap:anywhere]">{p.user.email} {p.user.telefone && <span className="whitespace-nowrap">· {p.user.telefone}</span>}</p>
          <p className="mt-2 flex flex-wrap gap-1.5"><SeloPagamento status={p.status} />{semVaga && <span className="selo-alerta">Sem vaga</span>}</p>
        </div>
        <Link href={`/admin/alunos/${p.user.id}`} className="btn-secundario max-sm:w-full">Abrir a ficha</Link>
      </section>

      {(p.problema || semVaga || p.status === "CONTESTADO") && (
        <section role="alert" className="flex items-start gap-3 rounded-2xl border border-alerta bg-alto p-5">
          <TriangleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-alerta" />
          <div className="flex-1">
            <p className="font-semibold">{p.problema ? (PROBLEMA[p.problema] ?? "Confira esta cobrança.") : semVaga ? "Esta pessoa pagou e está sem lugar na turma." : "A compra foi contestada no cartão. O acesso está parado; o lugar na turma continua dela."}</p>
            {semVaga && <p className="mt-1 text-sm text-suave">Aumente as vagas e chame da fila, coloque em outra turma pelo e-mail ou devolva o valor no painel do provedor.</p>}
            {semVaga && i?.turma && <Link href={`/admin/turmas/${i.turma.id}/${i.listaDeEspera ? "espera" : "alunos"}`} className="link text-sm">Abrir a turma</Link>}
          </div>
        </section>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="grid items-start gap-5 md:grid-cols-2">
          {grupos.map(([titulo, linhas]) => (
            <section key={titulo} className="painel">
              <h2 className="titulo-painel mb-2">{titulo}</h2>
              <dl className="lista text-sm">
                {linhas.map(([rotulo, valor]) => (
                  <div key={rotulo} className="flex justify-between gap-5 py-2.5 md:block"><dt className="shrink-0 text-[13px] text-fraco">{rotulo}</dt><dd className="text-right font-semibold [overflow-wrap:anywhere] md:text-left">{valor}</dd></div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <section className="painel">
          <h2 className="titulo-painel mb-3">O que aconteceu</h2>
          {historico.length === 0 ? <p className="text-suave">Nada registrado.</p> : (
            <ol className="grid gap-4">
              {historico.map((r, n) => (
                <li key={r.id} className="flex gap-3">
                  <span aria-hidden="true" className={`porta mt-1 h-4 w-3 shrink-0 ${n === 0 ? "bg-lima" : "bg-roxo"}`} />
                  <div><p className="font-semibold">{ACAO[r.acao] ?? r.acao}</p><p className="text-sm text-suave">{r.resumo}</p><p className="text-[13px] text-fraco">{horaCheia.format(r.criadoEm)}, por {r.atorNome}</p></div>
                </li>
              ))}
            </ol>
          )}
          {pagamento().modo === p.provedor && p.gatewayId && (
            <FormAcao acao={conferirAgora} botao="Conferir no provedor" classeBotao="btn-secundario w-full" className="mt-5 space-y-3 border-t border-linha pt-4">
              <input type="hidden" name="id" value={p.id} />
              <p className="text-sm text-fraco">Só pergunta a situação. Dar por pago ou devolver dinheiro não se faz aqui.</p>
            </FormAcao>
          )}
        </section>
      </div>
    </div>
  );
}
