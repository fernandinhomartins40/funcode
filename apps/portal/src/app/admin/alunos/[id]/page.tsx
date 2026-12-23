import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@funcode/db";
import { SenhaProvisoria, SuspenderOuReativar } from "@/components/acoes-pessoa";
import { Confirmar } from "@/components/dialogo";
import { FormAcao } from "@/components/form-acao";
import { Avatar, Barra, Cabecalho } from "@/components/pecas";
import { dataCurta } from "@/lib/datas";
import { ROTULO_STATUS } from "@/lib/assinaturas";
import { faz, nomeDaAcao, PAPEL, PRESENCA } from "@/lib/texto";
import { definirPapel, encerrarAcesso, liberarAcesso } from "@/server/acoes-admin";
import { painelDoAluno } from "@/server/aluno";
import { exigirAdmin } from "@/server/guardas";
import { filasDoAluno } from "@/server/turmas";

export const metadata = { title: "Pessoa" };

export default async function Pessoa({ params }: { params: Promise<{ id: string }> }) {
  const eu = await exigirAdmin();
  const { id } = await params;
  const [p, cursos, historico] = await Promise.all([
    prisma.user.findUnique({
      where: { id },
      include: {
        assinaturas: { include: { plan: true }, orderBy: { criadoEm: "desc" } },
        membroTurmas: { include: { cohort: true } },
        presencas: { include: { meeting: { select: { data: true, ordem: true, titulo: true, cohort: { select: { nome: true } } } } }, orderBy: { meeting: { data: "desc" } }, take: 6 },
      },
    }),
    prisma.course.findMany({ orderBy: { ordem: "asc" } }),
    prisma.adminAuditLog.findMany({ where: { entidade: "User", entidadeId: id }, orderBy: { criadoEm: "desc" }, take: 8 }),
  ]);
  if (!p) notFound();
  const lugares = await filasDoAluno(p.id);
  const painel = p.papel === "ALUNO" ? await painelDoAluno(p.id) : null;
  const suspensa = p.situacao === "SUSPENSO";
  const semAcesso = painel?.situacao === "sem-acesso";
  const dados = [
    ["Último acesso", faz(p.ultimoAcessoEm)],
    ["Conta criada", faz(p.criadoEm)],
    ["Telefone", p.telefone ?? "Não informado"],
    ["18 anos", p.maioridadeConfirmadaEm ? "Confirmado" : "Não confirmado"],
  ];

  return (
    <div className="space-y-5">
      <Cabecalho titulo={p.nome} apoio={<span className="break-all">{p.email}</span>} voltar={{ href: "/admin/alunos", rotulo: "Pessoas" }} />

      <section aria-label="Resumo" className="painel flex flex-col gap-4 md:flex-row md:items-center">
        <Avatar nome={p.nome} className="h-16 w-16 text-xl" />
        <p className="flex flex-wrap gap-2 md:flex-col md:items-start">
          <span className="selo">{PAPEL[p.papel]}</span>
          {suspensa ? <span className="selo-perigo">Suspenso</span> : semAcesso ? <span className="selo-alerta">Sem acesso</span> : <span className="selo-lima">Com acesso</span>}
        </p>
        <dl className="grid flex-1 grid-cols-2 gap-4 text-sm md:ml-4 lg:grid-cols-4">
          {dados.map(([rotulo, valor]) => (
            <div key={rotulo}><dt className="text-fraco">{rotulo}</dt><dd className="font-semibold">{valor}</dd></div>
          ))}
        </dl>
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <section className="painel space-y-3">
            <h2 className="titulo-painel">Acesso ao curso</h2>
            {p.assinaturas.length === 0 && <p className="text-suave">Nenhum acesso liberado.</p>}
            <ul className="lista">
              {p.assinaturas.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-2">
                  <span className="flex-1 basis-48">
                    <span className="block font-semibold">{a.plan.nome}</span>
                    <span className="text-sm text-fraco">{a.semExpiracao ? "Sem prazo" : a.cicloFimEm ? `Até ${dataCurta(a.cicloFimEm)}` : "Sem data"}</span>
                  </span>
                  <span className={a.status === "ATIVA" ? "selo-lima" : "selo"}>{ROTULO_STATUS[a.status]}</span>
                  {a.status === "ATIVA" && (
                    <Confirmar acao={encerrarAcesso} campos={{ id: p.id, assinaturaId: a.id }} rotulo="Encerrar" titulo={`Encerrar o acesso de ${p.nome}?`} confirmar="Encerrar o acesso">
                      <p>{a.plan.nome} deixa de valer agora. O progresso fica guardado, e dá para liberar de novo depois.</p>
                    </Confirmar>
                  )}
                </li>
              ))}
            </ul>
            {cursos.length === 0 ? (
              <p className="text-suave">Nenhum curso cadastrado.</p>
            ) : (
              <FormAcao acao={liberarAcesso} botao="Liberar por 1 ano" className="flex flex-wrap items-end gap-3 border-t border-linha pt-4">
                <input type="hidden" name="id" value={p.id} />
                <div className="flex-1 basis-52">
                  <label htmlFor="courseId" className="rotulo">Curso</label>
                  <select id="courseId" name="courseId" className="campo">
                    {cursos.map((c) => <option key={c.id} value={c.id}>{c.titulo}</option>)}
                  </select>
                </div>
              </FormAcao>
            )}
          </section>

          {painel && (
            <section className="painel">
              <h2 className="titulo-painel mb-3">Progresso</h2>
              {painel.total === 0 ? (
                <p className="text-suave">Sem lições liberadas para esta pessoa.</p>
              ) : (
                <>
                  <p className="mb-2 text-sm text-suave">{painel.feitas} de {painel.total} lições concluídas</p>
                  <Barra valor={painel.feitas} total={painel.total} rotulo="Lições concluídas" />
                  <ul className="mt-4 grid gap-2.5">
                    {painel.semanas.filter((s) => s.modulo?.licoes.length).map((s) => (
                      <li key={s.numero} className="grid grid-cols-[84px_minmax(0,1fr)_44px] items-center gap-3 text-sm">
                        <span className="text-suave">Semana {s.numero}</span>
                        <Barra valor={s.feitas} total={s.modulo!.licoes.length} rotulo={`Semana ${s.numero}`} className="h-1.5" />
                        <span className="text-right tabular-nums">{s.feitas}/{s.modulo!.licoes.length}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}

          <section className="painel">
            <h2 className="titulo-painel mb-3">Turmas e presença</h2>
            {p.membroTurmas.length === 0 ? (
              <p className="text-suave">Não está em nenhuma turma. Para incluir, abra a turma e adicione pelo e-mail.</p>
            ) : (
              <p className="flex flex-wrap gap-2">
                {p.membroTurmas.map((m) => (
                  <Link key={m.id} href={`/admin/turmas/${m.cohortId}`} className="selo-roxo min-h-[36px] px-4">{m.cohort.nome}</Link>
                ))}
              </p>
            )}
            {lugares.length > 0 && (
              <ul className="mt-3 grid gap-2">
                {lugares.map((l) => (
                  <li key={l.id}>
                    <Link href={l.porCidade ? "/admin/turmas/espera" : `/admin/turmas/${l.fila}/espera`} className="link text-sm">
                      {l.posicao}º na lista de espera de {l.nome}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {p.presencas.length > 0 && (
              <ul className="lista mt-4">
                {p.presencas.map((r) => (
                  <li key={r.id} className="flex justify-between gap-3 text-sm">
                    <span>{r.meeting.titulo || `Encontro ${r.meeting.ordem}`}, {dataCurta(r.meeting.data)}</span>
                    <span className={r.situacao === "PRESENTE" ? "text-lima" : r.situacao === "FALTA" ? "text-perigo" : "text-alerta"}>{PRESENCA[r.situacao]}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-5">
          <section className="painel space-y-5">
            <h2 className="titulo-painel">Conta</h2>
            <FormAcao acao={definirPapel} botao="Mudar papel" classeBotao="btn-secundario" className="space-y-3">
              <input type="hidden" name="id" value={p.id} />
              <div>
                <label htmlFor="papel" className="rotulo">Papel</label>
                <select id="papel" key={p.papel} name="papel" defaultValue={p.papel} className="campo">
                  <option value="ALUNO">Aluno</option>
                  <option value="INSTRUTOR">Instrutor</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </div>
            </FormAcao>
            {p.id === eu.id ? (
              <p className="border-t border-linha pt-4 text-sm text-fraco">Esta é a sua conta: a senha se troca no <Link href="/app/perfil" className="link min-h-0">perfil</Link>.</p>
            ) : (
              <div className="flex flex-wrap items-center gap-2 border-t border-linha pt-4">
                <SenhaProvisoria pessoa={p} />
                <SuspenderOuReativar pessoa={p} />
              </div>
            )}
          </section>

          <section className="painel">
            <h2 className="titulo-painel mb-3">Histórico desta conta</h2>
            {historico.length === 0 ? (
              <p className="text-suave">Nenhuma ação da equipe nesta conta.</p>
            ) : (
              <ul className="lista">
                {historico.map((r) => (
                  <li key={r.id}>
                    <p className="text-sm font-semibold">{nomeDaAcao(r.acao)}</p>
                    <p className="text-sm text-suave">{r.resumo}</p>
                    <p className="text-[13px] text-fraco">{faz(r.criadoEm)}, por {r.atorNome}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
