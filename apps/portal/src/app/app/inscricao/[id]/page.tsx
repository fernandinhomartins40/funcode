import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, CreditCard, FlaskConical } from "lucide-react";
import { prisma } from "@funcode/db";
import { AcompanharPagamento } from "@/components/acompanhar-pagamento";
import { Confirmar } from "@/components/dialogo";
import { Copiar } from "@/components/copiar";
import { Cabecalho } from "@/components/pecas";
import { SeloPagamento } from "@/components/selo-pagamento";
import { dataCurta } from "@/lib/datas";
import { reais } from "@/lib/dinheiro";
import { FORMA_PAGAMENTO, horaCheia } from "@/lib/texto";
import { cancelarPedido, simular } from "@/server/acoes-pagamento";
import { compraLigada, pagamento } from "@/server/configuracao";
import { exigirSessao } from "@/server/guardas";

export const metadata = { title: "Pagamento" };

const hora = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short", timeZone: "America/Sao_Paulo" });

function Final({ titulo, imagem, children }: { titulo: string; imagem: string; children: React.ReactNode }) {
  return (
    <section className="painel flex flex-col items-center gap-5 !p-6 text-center sm:flex-row sm:gap-8 sm:!p-8 sm:text-left">
      <img src={`/arte/codey-${imagem}.webp`} alt="" className="h-40 w-auto shrink-0 sm:h-56" />
      <div className="flex-1">
        <h2 className="text-2xl font-extrabold sm:text-[28px]">{titulo}</h2>
        <div className="mt-2 space-y-4 text-suave">{children}</div>
      </div>
    </section>
  );
}

export default async function Pagamento({ params }: { params: Promise<{ id: string }> }) {
  const eu = await exigirSessao();
  // O dono faz parte da busca: o endereço de outra pessoa responde como se não existisse.
  const p = await prisma.payment.findFirst({
    where: { id: (await params).id, userId: eu.id, provedor: { not: null } },
    include: { inscricao: { include: { turma: { select: { id: true, nome: true, inicioEm: true, membros: { where: { userId: eu.id }, select: { id: true } } } } } }, assinatura: { select: { cicloFimEm: true } } },
  });
  if (!p) notFound();
  const turma = p.inscricao?.turma ?? null;
  const naTurma = !!turma?.membros.length;
  const teste = pagamento().modo === "simulado" && p.provedor === "simulado";
  const pendente = p.status === "PENDENTE";
  const pronto = pendente && !!p.gatewayId && compraLigada();
  const reserva = p.inscricao?.reservaAte ?? null;
  const reservaVale = !!reserva && reserva > new Date();
  const refazer = compraLigada() && <Link href="/app/inscricao" className="btn-primario">Fazer nova inscrição</Link>;

  const pedido: [string, React.ReactNode][] = [
    ["Modalidade", p.inscricao ? (p.inscricao.modalidade === "ONLINE" ? "Só online" : "Presencial e online") : p.descricao],
    ["Turma", turma ? turma.nome : "No seu ritmo"],
    ...(turma?.inicioEm ? [["Começa em", dataCurta(turma.inicioEm)] as [string, string]] : []),
    ["Pagamento", FORMA_PAGAMENTO[p.formaPagamento ?? ""] ?? "Não informado"],
    ["Pedido em", horaCheia.format(p.criadoEm)],
    ...(p.pagoEm ? [["Pago em", horaCheia.format(p.pagoEm)] as [string, string]] : []),
    ...(p.status === "PAGO" && p.assinatura?.cicloFimEm ? [["Acesso até", dataCurta(p.assinatura.cicloFimEm)] as [string, string]] : []),
  ];

  return (
    <div className="space-y-5">
      <Cabecalho titulo={pendente ? "Falta só o pagamento" : "Sua inscrição"} />
      {(pronto || (p.status === "ATRASADO" && compraLigada())) && <AcompanharPagamento id={p.id} status={p.status} reservaAte={reserva?.getTime() ?? null} />}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          {p.problema && p.status !== "PAGO" ? (
            <Final titulo="Estamos conferindo o seu pagamento" imagem="pensativo">
              <p>Os dados que vieram da empresa de pagamento não batem com o seu pedido. A equipe já foi avisada. Não pague de novo.</p>
            </Final>
          ) : p.status === "PAGO" ? (
            p.problema ? (
              <Final titulo="Este pagamento foi em dobro" imagem="pensativo">
                <p>Você já tinha pago outra cobrança, e o seu acesso está ativo. A equipe foi avisada para devolver este valor.</p>
              </Final>
            ) : turma && !naTurma ? (
              <Final titulo="Pagamento confirmado. Falta a vaga na turma." imagem="pensativo">
                <p>O seu acesso ao curso já está aberto. Mas a turma <strong className="text-texto">{turma.nome}</strong> lotou antes da confirmação, e você ainda não está nela.</p>
                <p>{p.inscricao?.listaDeEspera ? "Você está na frente da lista de espera, antes de quem não pagou. " : ""}A equipe já foi avisada e vai abrir uma vaga ou combinar outra turma. Se preferir desistir, peça a devolução.</p>
                <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                  <Link href="/app/trilha" className="btn-primario">Começar pela trilha</Link>
                  <Link href="/app/turma" className="btn-secundario">Ver meu lugar na lista</Link>
                </div>
              </Final>
            ) : (
              <Final titulo="Tudo certo: você está no Fun Code" imagem="comemorando">
                <p>O pagamento foi confirmado e o curso está aberto{p.assinatura?.cicloFimEm ? ` até ${dataCurta(p.assinatura.cicloFimEm)}` : ""}.{naTurma && ` O seu lugar em ${turma!.nome} está garantido.`}</p>
                <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                  <Link href="/app" className="btn-primario">Começar</Link>
                  {naTurma && <Link href="/app/turma" className="btn-secundario"><CalendarDays aria-hidden="true" className="h-4 w-4" /> Ver as datas</Link>}
                </div>
              </Final>
            )
          ) : p.status === "ATRASADO" ? (
            <Final titulo="A cobrança venceu" imagem="pensativo">
              <p>O pagamento não foi confirmado a tempo{turma ? " e a vaga foi solta" : ""}. Se você pagou agora há pouco, espere: assim que a confirmação chegar, esta tela muda.</p>
              {refazer}
            </Final>
          ) : p.status === "CANCELADO" ? (
            <Final titulo="Inscrição cancelada" imagem="pensativo">
              <p>Nada foi cobrado. Você pode começar de novo quando quiser.</p>
              {refazer}
            </Final>
          ) : p.status === "ESTORNADO" ? (
            <Final titulo="O valor foi devolvido" imagem="boas-vindas">
              <p>O acesso ao curso foi encerrado{turma ? " e a vaga foi solta" : ""}. O seu progresso continua guardado para quando você voltar.</p>
              {refazer}
            </Final>
          ) : p.status === "CONTESTADO" ? (
            <Final titulo="A compra foi contestada no cartão" imagem="pensativo">
              <p>O acesso fica parado até a decisão da operadora. O seu lugar na turma continua guardado. Se não foi você, fale com a equipe.</p>
            </Final>
          ) : !pronto ? (
            <Final titulo="O pagamento não está disponível agora" imagem="pensativo">
              <p>Nada foi cobrado. Tente de novo mais tarde.</p>
            </Final>
          ) : (
            <section aria-labelledby="pagar" className="painel sm:!p-6">
              {p.formaPagamento === "PIX" && p.pixImagem && p.pixCodigo ? (
                <div className="grid gap-6 md:grid-cols-[232px_minmax(0,1fr)]">
                  <div className="mx-auto w-full max-w-[232px]">
                    <img src={`data:image/png;base64,${p.pixImagem}`} alt="QR Code do Pix" width={232} height={232} className="h-auto w-full rounded-2xl bg-white p-2" />
                    <p className="mt-2 text-center text-[13px] text-fraco" role="status">Esperando o pagamento…</p>
                  </div>
                  <div>
                    <h2 id="pagar" className="text-xl font-extrabold">Pague {reais(p.valorCentavos)} com Pix</h2>
                    <ol className="mt-3 grid gap-2 text-sm text-suave">
                      {["Abra o aplicativo do seu banco.", "Escolha Pix e aponte para o QR Code, ou cole o código.", "Volte aqui: a tela muda sozinha quando o pagamento cair."].map((t, i) => (
                        <li key={t} className="flex gap-2.5"><span aria-hidden="true" className="font-titulo font-extrabold text-lima">{i + 1}</span>{t}</li>
                      ))}
                    </ol>
                    <label htmlFor="codigo" className="rotulo mt-5">Pix copia e cola</label>
                    <textarea id="codigo" readOnly rows={3} value={p.pixCodigo} className="campo resize-none break-all font-mono !text-[13px]" />
                    <Copiar texto={p.pixCodigo} rotulo="Copiar o código" className="btn-primario mt-3 w-full sm:w-auto" />
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-start gap-4">
                  <span aria-hidden="true" className="porta grid h-16 w-14 place-items-center bg-roxo"><CreditCard className="h-7 w-7 text-white" /></span>
                  <div>
                    <h2 id="pagar" className="text-xl font-extrabold">Pague {reais(p.valorCentavos)} no cartão</h2>
                    <p className="mt-2 max-w-lg text-suave">Você digita o cartão na página da empresa de pagamento. O portal nunca vê o número. Depois de pagar, volte aqui: a tela muda sozinha.</p>
                  </div>
                  {p.linkPagamento && (
                    teste
                      ? <Link href={p.linkPagamento} className="btn-primario">Abrir a página de teste</Link>
                      : <a href={p.linkPagamento} target="_blank" rel="noreferrer" className="btn-primario">Abrir a página do cartão</a>
                  )}
                  <p className="text-[13px] text-fraco" role="status">Esperando o pagamento…</p>
                </div>
              )}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-linha pt-4">
                <p className="flex-1 basis-64 text-sm text-suave">
                  {reservaVale ? (
                    <>Sua vaga está guardada até as <strong className="text-lima">{hora.format(reserva)}</strong>. Depois disso ela pode ir para outra pessoa.</>
                  ) : turma && !naTurma ? (
                    <span className="text-alerta">A reserva da vaga terminou. Se a turma lotar antes do pagamento, você entra na frente da lista de espera.</span>
                  ) : (
                    <>Dá para pagar até {dataCurta(p.vencimentoEm)}.</>
                  )}
                </p>
                <Confirmar acao={cancelarPedido} campos={{ id: p.id }} rotulo="Cancelar o pedido" titulo="Cancelar esta inscrição?" confirmar="Cancelar o pedido">
                  <p>{turma ? "A cobrança é cancelada e a vaga volta para a turma." : "A cobrança é cancelada."} Nada foi cobrado de você.</p>
                </Confirmar>
              </div>
            </section>
          )}

          {teste && ["PENDENTE", "ATRASADO", "PAGO"].includes(p.status) && (
            <section aria-labelledby="teste" className="rounded-2xl border-2 border-dashed border-alerta/60 p-5">
              <h2 id="teste" className="flex items-center gap-2 font-titulo font-bold text-alerta"><FlaskConical aria-hidden="true" className="h-5 w-5" /> Ferramentas de teste</h2>
              <p className="mb-3 mt-1 text-sm text-suave">Fazem o papel do banco. Só existem neste ambiente.</p>
              <div className="flex flex-wrap gap-2">
                {(p.status === "PAGO" ? [["estornar", "Simular devolução"]] : p.status === "ATRASADO" ? [["pagar", "Simular pagamento atrasado"]] : [["pagar", "Simular pagamento"], ["vencer", "Simular vencimento"]]).map(([passo, rotulo]) => (
                  <form key={passo} action={simular}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="passo" value={passo} />
                    <button type="submit" className="btn-secundario">{rotulo}</button>
                  </form>
                ))}
              </div>
            </section>
          )}
        </div>

        <section aria-labelledby="pedido" className="painel">
          <div className="flex items-center justify-between gap-2">
            <h2 id="pedido" className="titulo-painel">Seu pedido</h2>
            <SeloPagamento status={p.status} />
          </div>
          <p className="mt-3 font-titulo text-3xl font-extrabold">{reais(p.valorCentavos)}</p>
          <dl className="lista mt-3 text-sm">
            {pedido.map(([rotulo, valor]) => (
              <div key={rotulo} className="flex justify-between gap-4 py-2"><dt className="text-fraco">{rotulo}</dt><dd className="text-right font-semibold">{valor}</dd></div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
