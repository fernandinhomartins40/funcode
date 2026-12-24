import Link from "next/link";
import { ChevronRight, MonitorSmartphone, Radio } from "lucide-react";
import { prisma } from "@funcode/db";
import { Aviso } from "@/components/aviso";
import { Jornada } from "@/components/jornada";
import { BlocoData, Onde } from "@/components/pecas";
import { Rico } from "@/components/rico";
import { dataLonga, faixaHoraria } from "@/lib/datas";
import { contagem, faz, hoje, plural } from "@/lib/texto";
import { painelDoAluno } from "@/server/aluno";
import { computadoresDe } from "@/server/aparelhos";
import { aulasDoAluno } from "@/server/aula";
import { compraLigada, enderecoDaPonte } from "@/server/configuracao";
import { exigirSessao } from "@/server/guardas";
import { pedidoAberto } from "@/server/inscricoes";
import { filasDoAluno } from "@/server/turmas";

export const metadata = { title: "Início" };

export default async function InicioDoAluno({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const eu = await exigirSessao();
  const [painel, encontros, avisos, novos, lugares, pedido, { erro }, pcs, aulas] = await Promise.all([
    painelDoAluno(eu.id),
    prisma.cohortMeeting.findMany({
      // Suspenso não vê data nem sala.
      where: { cohort: { membros: { some: { userId: eu.id, user: { situacao: "ATIVO" } } } }, canceladoEm: null, data: { gte: hoje() } },
      include: { cohort: { select: { nome: true } } },
      orderBy: [{ data: "asc" }, { horaInicio: "asc" }],
      take: 3,
    }),
    prisma.notification.findMany({ where: { userId: eu.id }, orderBy: { criadoEm: "desc" }, take: 3 }),
    prisma.notification.count({ where: { userId: eu.id, lidoEm: null } }),
    filasDoAluno(eu.id),
    compraLigada() ? pedidoAberto(eu.id) : null,
    searchParams,
    enderecoDaPonte() && eu.situacao !== "SUSPENSO" ? computadoresDe(eu.id) : [],
    aulasDoAluno(eu.id),
  ]);
  const aoVivo = aulas.find((a) => a.aoVivo);
  const ligado = pcs.find((p) => p.ligado);
  const { situacao, semanas, atual, proxima, total, feitas } = painel;
  const [encontro, ...depois] = encontros;
  // A semana da próxima lição; sem ela, a primeira que já tem título.
  const daVez = atual ?? semanas.find((s) => s.modulo && s.estado !== "feita");

  const posicao = atual?.modulo && proxima ? atual.modulo.licoes.findIndex((l) => l.id === proxima.id) + 1 : 0;
  const destaque = {
    "em-curso": {
      titulo: proxima?.titulo,
      texto: atual && `Semana ${atual.numero}, lição ${posicao} de ${atual.modulo!.licoes.length}. Cerca de ${proxima?.tempoEstimado} minutos.`,
      imagem: "apontando",
      acao: proxima && { href: `/app/licao/${proxima.id}`, rotulo: feitas ? "Continuar" : "Começar" },
    },
    concluido: {
      titulo: "Você concluiu todas as lições publicadas",
      texto: "Reveja o que quiser na trilha. Lições novas aparecem aqui.",
      imagem: "comemorando",
      acao: { href: "/app/trilha", rotulo: "Rever a trilha" },
    },
    "sem-conteudo": {
      titulo: "As aulas ainda não foram publicadas",
      texto: "Seu acesso está ativo. Assim que a primeira semana sair, ela aparece aqui.",
      imagem: "programando",
      acao: null,
    },
    "sem-acesso": {
      ...(pedido
        ? { titulo: "Falta pagar a sua inscrição", texto: "O pedido está aberto. Assim que o pagamento for confirmado, a primeira lição aparece aqui.", imagem: "pensativo" as const, acao: { href: `/app/inscricao/${pedido.id}`, rotulo: "Voltar ao pagamento" } }
        : compraLigada()
          ? { titulo: "Faça a sua inscrição no Fun Code", texto: "Escolha a turma ou estude no seu ritmo. São 12 semanas de curso e 1 ano de plataforma.", imagem: "boas-vindas" as const, acao: { href: "/app/inscricao", rotulo: "Fazer a inscrição" } }
          : { titulo: "Seu acesso ao curso ainda não foi liberado", texto: `Falta a equipe do Fun Code liberar o curso para ${eu.email}. Depois disso, a primeira lição aparece aqui.`, imagem: "pensativo" as const, acao: { href: "/app/perfil", rotulo: "Conferir meus dados" } }),
    },
    suspenso: {
      titulo: "Seu acesso está suspenso",
      texto: "Seu progresso continua guardado. Fale com a equipe do Fun Code para reativar.",
      imagem: "pensativo",
      acao: null,
    },
  }[situacao];

  return (
    <div className="space-y-5">
      {erro === "sem-permissao" && <Aviso>Sua conta não tem acesso àquela área.</Aviso>}
      <p className="text-suave">Olá, {eu.nome.split(" ")[0]}.</p>

      {aoVivo && (
        <Link href={`/app/aula/${aoVivo.encontroId}`} className="!mt-2 flex items-center gap-4 rounded-2xl bg-lima p-4 text-noite hover:bg-lima-claro">
          <Radio aria-hidden="true" className="h-7 w-7 shrink-0" />
          <span className="flex-1 leading-snug">
            <span className="block font-titulo text-lg font-extrabold">A aula está ao vivo</span>
            <span className="block text-sm font-semibold">{aoVivo.aula}</span>
          </span>
          <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0" />
        </Link>
      )}

      <section aria-labelledby="destaque" className="relative isolate !mt-2 overflow-hidden rounded-[22px] bg-roxo text-white shadow-[0_30px_60px_-34px_rgba(99,57,245,.9)]">
        {/* A porta da marca atrás do Codey. */}
        <div aria-hidden="true" className="porta absolute -bottom-6 -right-3 -z-10 h-52 w-52 bg-lima sm:right-6 sm:top-5 sm:h-auto sm:w-[300px]" />
        <div aria-hidden="true" className="porta absolute -bottom-6 right-0 -z-10 h-48 w-[184px] bg-roxo-fundo sm:right-9 sm:top-8 sm:h-auto sm:w-[276px]" />
        <div className="grid min-h-[300px] content-center justify-items-start gap-4 p-6 sm:p-9 sm:pr-[340px]">
          {situacao === "em-curso" && <p className="-mb-2 font-semibold text-lima">{feitas ? "Continue daqui" : "Comece por aqui"}</p>}
          <h1 id="destaque" className="text-[28px] font-extrabold leading-[1.1] sm:text-[40px]">
            {destaque.titulo}
          </h1>
          {destaque.texto && <p className="max-w-md text-[17px] text-[#efeaff]">{destaque.texto}</p>}
          {destaque.acao && (
            <Link href={destaque.acao.href} className="btn-primario mt-1 min-h-[52px] px-7 text-base">
              {destaque.acao.rotulo}
            </Link>
          )}
        </div>
        <img
          src={`/arte/codey-${destaque.imagem}.webp`}
          alt=""
          className="pointer-events-none ml-auto mr-4 -mt-2 h-48 w-auto sm:absolute sm:bottom-0 sm:right-14 sm:mr-0 sm:mt-0 sm:h-[280px]"
        />
      </section>

      {pcs.length > 0 && (
        <Link href="/app/acompanhar" className="painel flex items-center gap-4 !py-4 transition-colors hover:bg-alto">
          <span className={`porta grid h-14 w-12 shrink-0 place-items-center ${ligado ? "bg-lima text-noite" : "bg-alto text-fraco"}`}>
            <MonitorSmartphone aria-hidden="true" className="h-6 w-6" />
          </span>
          <span className="flex-1">
            <span className="titulo-painel block">Acompanhar o computador</span>
            <span className="text-sm text-suave">{ligado ? `${ligado.nomePc} está ligado agora` : "Nenhum computador ligado agora"}</span>
          </span>
          <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-lilas" />
        </Link>
      )}

      {lugares.map((l) => (
        <Link key={l.id} href="/app/turma" className="painel flex items-center gap-4 !py-3 hover:bg-alto">
          <span className="porta grid h-12 w-10 shrink-0 place-items-center bg-lima font-titulo text-lg font-extrabold text-noite">{l.posicao}º</span>
          <span className="flex-1">
            <span className="block font-semibold">Você está na lista de espera</span>
            <span className="block text-sm text-suave">{l.porCidade ? `Próxima turma em ${l.nome}` : l.nome}</span>
          </span>
          <ChevronRight aria-hidden="true" className="h-5 w-5 text-fraco" />
        </Link>
      ))}

      <section aria-labelledby="jornada" className="painel">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="jornada" className="titulo-painel">Suas {semanas.length} semanas</h2>
          <p className="text-sm text-suave">{total ? `${feitas} de ${plural(total, "lição concluída", "lições concluídas")}` : "Nenhuma lição liberada ainda"}</p>
        </div>
        <Jornada semanas={semanas} />
        {daVez?.modulo && (
          <div className="mt-4 grid gap-x-8 gap-y-3 border-t border-linha pt-4 md:grid-cols-2">
            <div>
              <p className="text-[13px] font-semibold text-lima">Semana {daVez.numero}</p>
              <h3 className="text-lg font-bold leading-snug">{daVez.modulo.titulo}</h3>
              {daVez.modulo.projeto && <p className="mt-1 text-sm text-suave">Projeto: <Rico>{daVez.modulo.projeto}</Rico></p>}
              <Link href={`/app/trilha#semana-${daVez.numero}`} className="link text-sm">Ver a semana</Link>
            </div>
            {daVez.modulo.objetivos.length > 0 && (
              <ul aria-label="O que você sai fazendo" className="grid content-start gap-2 text-sm text-suave">
                {daVez.modulo.objetivos.map((o) => (
                  <li key={o} className="flex gap-2.5">
                    <span aria-hidden="true" className="porta mt-1.5 h-2.5 w-2 shrink-0 bg-lima" />
                    <span><Rico>{o}</Rico></span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <section aria-labelledby="encontro" className="painel">
          <h2 id="encontro" className="titulo-painel mb-4">Próximo encontro</h2>
          {encontro ? (
            <>
              <div className="flex gap-4">
                <BlocoData data={encontro.data} destaque />
                <div className="flex-1">
                  <p className="font-titulo text-2xl font-extrabold text-lima">{contagem(encontro.data)}</p>
                  <p className="font-semibold">{encontro.titulo || `Encontro ${encontro.ordem}`}</p>
                  <p className="text-sm text-suave">
                    {dataLonga(encontro.data)}
                    {encontro.horaInicio && `, ${faixaHoraria(encontro.horaInicio, encontro.horaFim)}`}
                  </p>
                  <div className="mt-1"><Onde {...encontro} /></div>
                </div>
              </div>
              {encontro.pauta && <p className="mt-4 rounded-xl bg-chao p-3.5 text-sm text-suave">{encontro.pauta}</p>}
              {depois.length > 0 && (
                <ul className="lista mt-4 border-t border-linha pt-3">
                  {depois.map((e) => (
                    <li key={e.id} className="flex justify-between gap-3 text-sm">
                      <span>{e.titulo || `Encontro ${e.ordem}`}</span>
                      <span className="shrink-0 text-fraco">{dataLonga(e.data)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <Link href="/app/turma" className="link mt-2 text-sm">Ver a turma</Link>
            </>
          ) : (
            <p className="text-suave">Nenhum encontro marcado. Quando a sua turma tiver datas, elas aparecem aqui.</p>
          )}
        </section>

        <section aria-labelledby="avisos" className="painel">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id="avisos" className="titulo-painel">Avisos</h2>
            {novos > 0 && <span className="selo-lima">{plural(novos, "novo", "novos")}</span>}
          </div>
          {avisos.length === 0 ? (
            <p className="text-suave">Nenhum aviso por enquanto.</p>
          ) : (
            <>
              <ul className="lista">
                {avisos.map((a) => (
                  <li key={a.id} className="flex gap-3">
                    <span aria-hidden="true" className={`mt-2 h-2 w-2 shrink-0 rounded-full ${a.lidoEm ? "bg-linha" : "bg-lima"}`} />
                    <div>
                      <p className="font-semibold">
                        {a.titulo}
                        {!a.lidoEm && <span className="sr-only"> (não lido)</span>}
                      </p>
                      <p className="line-clamp-2 text-sm text-suave">{a.corpo}</p>
                      <p className="text-[13px] text-fraco">{faz(a.criadoEm)}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <Link href="/app/notificacoes" className="link mt-2 text-sm">Ver todos os avisos</Link>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
