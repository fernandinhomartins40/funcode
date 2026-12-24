import Link from "next/link";
import { ChevronRight, Download, Megaphone, Plus, UserPlus } from "lucide-react";
import { Barra, BlocoData, Cabecalho } from "@/components/pecas";
import { faixaHoraria } from "@/lib/datas";
import { contagem, faz, nomeDaAcao, plural, SITUACAO_TURMA } from "@/lib/texto";
import { exigirAdmin } from "@/server/guardas";
import { visaoGeral } from "@/server/painel";

export const metadata = { title: "Admin" };

const curta = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

export default async function PainelAdmin() {
  await exigirAdmin();
  const v = await visaoGeral();

  const comVagas = v.turmas.filter((t) => t.vagas !== null && t.situacao !== "RASCUNHO");
  const vagas = comVagas.reduce((s, t) => s + t.vagas!, 0);
  const ocupadas = comVagas.reduce((s, t) => s + t._count.membros, 0);

  const indicadores = [
    { rotulo: "Alunos", valor: v.alunos, contexto: v.novos ? `${plural(v.novos, "conta nova", "contas novas")} em 7 dias` : "Nenhuma conta nova em 7 dias", href: "/admin/alunos?filtro=alunos" },
    { rotulo: "Com acesso ao curso", valor: v.ativos, contexto: v.alunos ? `de ${plural(v.alunos, "aluno", "alunos")}` : "Ninguém cadastrado", barra: [v.ativos, v.alunos] },
    { rotulo: "Entraram em 7 dias", valor: v.entraram, contexto: v.alunos ? `de ${plural(v.alunos, "aluno", "alunos")}` : "Sem entradas", barra: [v.entraram, v.alunos] },
    vagas
      ? { rotulo: "Vagas ocupadas", valor: ocupadas, contexto: `de ${vagas}, em ${plural(comVagas.length, "turma", "turmas")}`, barra: [ocupadas, vagas], href: "/admin/turmas" }
      : { rotulo: "Turmas ativas", valor: v.turmas.filter((t) => t.situacao !== "RASCUNHO").length, contexto: "Nenhuma com limite de vagas", href: "/admin/turmas" },
  ];
  const pessoas = (f: string) => `/admin/alunos?filtro=${f}`;
  const atencao = [
    { n: v.inscricoes["sem-vaga"], um: "aluno pagou e está sem vaga", muitos: "alunos pagaram e estão sem vaga", href: "/admin/inscricoes?filtro=sem-vaga", acao: "Resolver" },
    { n: v.inscricoes.problema, um: "pagamento precisa da equipe", muitos: "pagamentos precisam da equipe", href: "/admin/inscricoes?filtro=problema", acao: "Conferir" },
    { n: v.cursoFechado, um: "curso com lições ainda em rascunho", muitos: "cursos com lições ainda em rascunho", href: "/admin/curso", acao: "Publicar" },
    ...v.paraChamar.map((t) => ({ n: t.vagas === null ? 1 : t.vagas - t._count.membros - t._count.inscricoes, um: `vaga com fila em ${t.nome}`, muitos: `vagas com fila em ${t.nome}`, href: `/admin/turmas/${t.id}/espera`, acao: "Chamar" })),
    { n: v.esperando, um: "lugar na lista de espera", muitos: "lugares na lista de espera", href: "/admin/turmas/espera", acao: "Ver" },
    { n: v.semAcesso, um: "aluno sem acesso ao curso", muitos: "alunos sem acesso ao curso", href: pessoas("sem-acesso"), acao: "Liberar" },
    { n: v.semEntrar, um: "com acesso, sem entrar há 7 dias", muitos: "com acesso, sem entrar há 7 dias", href: pessoas("sem-entrar"), acao: "Ver" },
    ...(v.licoes ? [{ n: v.parados, um: "entrou, mas não concluiu lição em 7 dias", muitos: "entraram, mas não concluíram lição em 7 dias", href: pessoas("parados"), acao: "Ver" }] : []),
    { n: v.semTurma, um: "com acesso e sem turma", muitos: "com acesso e sem turma", href: pessoas("sem-turma"), acao: "Ver" },
  ].filter((a) => a.n > 0);
  const pico = Math.max(1, ...v.porSemana.map((s) => s.quantos));

  return (
    <div className="space-y-5">
      <Cabecalho titulo="Visão geral" apoio={new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Sao_Paulo" }).format(new Date()).replace(/^./, (c) => c.toUpperCase())}>
        <Link href="/admin/turmas/nova" className="btn-primario">
          <Plus aria-hidden="true" className="h-4 w-4" /> Nova turma
        </Link>
        <Link href="/admin/alunos#nova" className="btn-secundario">
          <UserPlus aria-hidden="true" className="h-4 w-4" /> Criar conta
        </Link>
        <Link href="/admin/avisos" className="btn-secundario">
          <Megaphone aria-hidden="true" className="h-4 w-4" /> Enviar aviso
        </Link>
      </Cabecalho>

      <dl className="painel grid grid-cols-2 gap-px !bg-linha !p-0 lg:grid-cols-4">
        {indicadores.map((i, n) => (
          <div key={i.rotulo} className={`relative bg-painel p-4 sm:p-5 ${n === 0 ? "rounded-tl-2xl lg:rounded-l-2xl" : n === 1 ? "rounded-tr-2xl lg:rounded-none" : n === 2 ? "rounded-bl-2xl lg:rounded-none" : "rounded-br-2xl lg:rounded-r-2xl"}`}>
            <dt className="text-sm font-semibold text-suave">{i.href ? <Link href={i.href} className="after:absolute after:inset-0 hover:underline">{i.rotulo}</Link> : i.rotulo}</dt>
            <dd className="mt-1 font-titulo text-[34px] font-extrabold leading-none sm:text-[40px]">{i.valor}</dd>
            <dd className="mt-1.5 text-[13px] text-fraco">{i.contexto}</dd>
            {i.barra && <dd className="mt-3"><Barra valor={i.barra[0]!} total={i.barra[1]!} rotulo={i.rotulo} className="h-1.5" /></dd>}
          </div>
        ))}
      </dl>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <section aria-labelledby="atencao" className="painel">
            <h2 id="atencao" className="titulo-painel mb-3">Precisa de atenção</h2>
            {atencao.length === 0 ? (
              <p className="text-suave">{v.alunos ? "Nada pendente: todos os alunos estão com acesso, turma e em dia." : "Quando houver alunos, aparece aqui quem precisa de ajuda."}</p>
            ) : (
              <ul className="grid gap-1.5">
                {atencao.map((a) => (
                  <li key={a.href}>
                    <Link href={a.href} className="flex min-h-[56px] items-center gap-4 rounded-xl bg-chao px-4 py-2 hover:bg-alto">
                      <span className="w-10 shrink-0 font-titulo text-2xl font-extrabold text-alerta">{a.n}</span>
                      <span className="flex-1 text-[15px]">{a.n === 1 ? a.um : a.muitos}</span>
                      <span className="flex items-center gap-1 text-sm font-semibold text-lilas">
                        {a.acao} <ChevronRight aria-hidden="true" className="h-4 w-4" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="turmas" className="painel">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id="turmas" className="titulo-painel">Turmas</h2>
              <Link href="/admin/turmas" className="link min-h-0 text-sm">Todas</Link>
            </div>
            {v.turmas.length === 0 ? (
              <p className="text-suave">Nenhuma turma aberta. Crie a primeira em “Nova turma”.</p>
            ) : (
              <ul className="lista">
                {v.turmas.slice(0, 6).map((t) => (
                  <li key={t.id}>
                    <Link href={`/admin/turmas/${t.id}`} className="grid items-center gap-x-4 gap-y-1.5 rounded-lg hover:bg-alto/50 sm:grid-cols-[minmax(0,1fr)_170px_150px]">
                      <span>
                        <span className="block font-semibold">{t.nome}</span>
                        <span className="text-[13px] text-fraco">{t.instrutor?.nome ?? "Sem professor"}</span>
                      </span>
                      <span>
                        <span className="mb-1 block text-[13px] text-suave">
                          {t.vagas ? `${t.vagas ? t._count.membros : 0} de ${t.vagas} vagas` : plural(t._count.membros, "aluno", "alunos")}
                        </span>
                        {t.vagas && <Barra valor={t._count.membros} total={t.vagas} rotulo={`Vagas ocupadas em ${t.nome}`} className="h-1.5" />}
                      </span>
                      <span className="sm:text-right">
                        <span className={t.situacao === "EM_ANDAMENTO" ? "selo-roxo" : t.situacao === "INSCRICOES_ABERTAS" ? "selo-lima" : "selo"}>{SITUACAO_TURMA[t.situacao]}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {v.semanas.some((s) => s.concluiram > 0) && (
            <section aria-labelledby="semanas" className="painel">
              <h2 id="semanas" className="titulo-painel">Quem concluiu cada semana</h2>
              <p className="mb-3 text-sm text-fraco">Alunos com todas as lições da semana feitas, sobre {plural(v.ativos, "aluno com acesso", "alunos com acesso")}.</p>
              <ul className="grid gap-2.5">
                {v.semanas.map((s) => (
                  <li key={s.id} className="grid grid-cols-[76px_minmax(0,1fr)_32px] items-center gap-3 text-sm">
                    <span className="text-suave" title={s.titulo}>Semana {s.ordem}</span>
                    <Barra valor={s.concluiram} total={v.ativos} rotulo={`Semana ${s.ordem}`} className="h-2.5" />
                    <span className="text-right font-semibold">{s.concluiram}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="space-y-5">
          <section aria-labelledby="proximos" className="painel">
            <h2 id="proximos" className="titulo-painel mb-3">Próximos encontros</h2>
            {v.encontros.length === 0 ? (
              <p className="text-suave">Nenhum encontro marcado.</p>
            ) : (
              <ul className="lista">
                {v.encontros.map((e, n) => (
                  <li key={e.id}>
                    <Link href={`/admin/turmas/${e.cohort.id}`} className="flex gap-3 rounded-lg hover:bg-alto/50">
                      <BlocoData data={e.data} destaque={n === 0} />
                      <span className="flex-1">
                        <span className="block font-semibold">{e.cohort.nome}</span>
                        <span className="block text-sm text-suave">{[contagem(e.data), faixaHoraria(e.horaInicio, e.horaFim)].filter(Boolean).join(", ")}</span>
                        <span className="text-[13px] text-fraco">{plural(e.cohort._count.membros, "aluno", "alunos")}, {e.cohort.instrutor?.nome ?? "sem professor"}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {v.porSemana.some((s) => s.quantos > 0) && (
            <section aria-labelledby="contas" className="painel">
              <h2 id="contas" className="titulo-painel">Contas novas por semana</h2>
              <p className="text-sm text-fraco">Últimas 8 semanas</p>
              <ol className="mt-3 grid h-36 grid-cols-8 items-end gap-2">
                {v.porSemana.map((s, n) => (
                  <li key={n} className="flex h-full flex-col justify-end text-center">
                    <span aria-hidden="true" className="text-[12px] font-semibold text-suave">{s.quantos}</span>
                    <span aria-hidden="true" className={`mx-auto w-full max-w-[26px] rounded-t-md ${n === 7 ? "bg-lima" : "bg-roxo"}`} style={{ height: `${Math.max(2, (s.quantos / pico) * 72)}%` }} />
                    <span aria-hidden="true" className="mt-1 text-[11px] text-fraco">{curta.format(s.inicio).slice(0, 5)}</span>
                    <span className="sr-only">Semana a partir de {curta.format(s.inicio)}: {plural(s.quantos, "conta", "contas")}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}


          <a href="/admin/relatorios/alunos.csv" className="btn-secundario w-full">
            <Download aria-hidden="true" className="h-4 w-4" /> Baixar lista de alunos (CSV)
          </a>
        </div>
      </div>

      <section aria-labelledby="atividade" className="painel">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="atividade" className="titulo-painel">Atividade recente</h2>
          <Link href="/admin/auditoria" className="link min-h-0 text-sm">Histórico</Link>
        </div>
        {v.atividade.length === 0 ? (
          <p className="text-suave">Nada registrado ainda.</p>
        ) : (
          <ol className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
            {v.atividade.slice(0, 6).map((r) => (
              <li key={r.id} className="border-l-2 border-roxo pl-3">
                <p className="text-sm font-semibold">{nomeDaAcao(r.acao)}</p>
                <p className="break-words text-sm text-suave">{r.resumo}</p>
                <p className="text-[13px] text-fraco">{faz(r.criadoEm)}, por {r.atorNome}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
