import Link from "next/link";
import { prisma } from "@funcode/db";
import { Confirmar } from "@/components/dialogo";
import { FormAcao } from "@/components/form-acao";
import { Avatar, Barra } from "@/components/pecas";
import { plural } from "@/lib/texto";
import { adicionarMembro, removerMembro } from "@/server/acoes-turmas";
import { comAcesso } from "@/server/painel";
import { turmaDoAdmin } from "@/server/turmas";

export const metadata = { title: "Alunos da turma" };

export default async function AlunosDaTurma({ params }: { params: Promise<{ id: string }> }) {
  const turma = await turmaDoAdmin((await params).id);
  const [semTurma, naFila] = await Promise.all([
    prisma.user.findMany({
      where: { AND: [{ papel: "ALUNO" }, comAcesso(), { membroTurmas: { none: {} } }] },
      orderBy: { nome: "asc" },
      take: 100,
      select: { email: true, nome: true },
    }),
    prisma.inscricao.count({ where: { fila: turma.id, listaDeEspera: true } }),
  ]);
  const livres = turma.vagas === null ? null : Math.max(0, turma.vagas - turma.membros.length - turma._count.inscricoes);
  const fechada = turma.situacao === "CANCELADA" || turma.situacao === "CONCLUIDA";
  const chamadas = turma.encontros.filter((e) => !e.canceladoEm && e.presencas.length > 0);

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_290px]">
      <section aria-label="Alunos da turma" className="painel !p-3 sm:!p-4 xl:order-1">
        <h2 className="titulo-painel px-2 pb-2 pt-1">{turma.membros.length ? plural(turma.membros.length, "aluno na turma", "alunos na turma") : "Ninguém na turma ainda"}</h2>
        {turma.membros.length === 0 ? (
          <p className="px-2 pb-3 text-suave">Inclua pelo e-mail da conta, ou crie a conta antes em <Link href="/admin/alunos#nova" className="link min-h-0">Pessoas</Link>.</p>
        ) : (
          <table className="tabela">
            <thead><tr><th>Aluno</th><th>Telefone</th><th>Presença</th><th><span className="sr-only">Ações</span></th></tr></thead>
            <tbody>
              {turma.membros.map((m) => {
                const dele = chamadas.flatMap((e) => e.presencas).filter((p) => p.userId === m.userId);
                return (
                  <tr key={m.id}>
                    <td>
                      <Link href={`/admin/alunos/${m.user.id}`} className="flex min-h-[44px] items-center gap-3 hover:underline">
                        <Avatar nome={m.user.nome} />
                        <span className="[overflow-wrap:anywhere] md:min-w-[215px]">
                          <span className="block font-semibold">{m.user.nome}</span>
                          <span className="block break-words text-[13px] text-fraco">{m.user.email}</span>
                        </span>
                      </Link>
                    </td>
                    <td data-l="Telefone" className="whitespace-nowrap">{m.user.telefone ?? <span className="text-fraco">Não informado</span>}</td>
                    <td data-l="Presença" className="whitespace-nowrap">{dele.length ? `${dele.filter((p) => p.situacao === "PRESENTE").length} de ${dele.length}` : <span className="text-fraco">Sem chamada</span>}</td>
                    <td className="md:text-right">
                      <Confirmar acao={removerMembro} campos={{ cohortId: turma.id, userId: m.userId }} rotulo="Tirar" nomeAcessivel={`Tirar ${m.user.nome} da turma`} titulo={`Tirar ${m.user.nome} da turma?`} confirmar="Tirar da turma">
                        <p>A pessoa deixa de ver as datas e a sala desta turma. As presenças já registradas ficam guardadas e o acesso ao curso não muda.</p>
                        {naFila > 0 && <p>A vaga abre, mas ninguém da lista de espera entra sozinho: chame na aba Lista de espera.</p>}
                      </Confirmar>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className="painel order-first space-y-4 xl:order-2">
        <div>
          <h2 className="titulo-painel">Vagas</h2>
          <p className="mt-1 font-titulo text-3xl font-extrabold">{livres === null ? "Sem limite" : livres === 0 ? "Lotada" : plural(livres, "livre", "livres")}</p>
          {turma.vagas !== null && (
            <>
              <p className="mb-2 text-sm text-fraco">{turma.membros.length} de {turma.vagas} ocupadas{turma._count.inscricoes > 0 && `, ${plural(turma._count.inscricoes, "guardada", "guardadas")} para quem está pagando`}</p>
              <Barra valor={turma.membros.length} total={turma.vagas} rotulo="Vagas ocupadas" />
            </>
          )}
        </div>
        {fechada ? (
          <p className="border-t border-linha pt-4 text-suave">Turma {turma.situacao === "CANCELADA" ? "cancelada" : "concluída"}: não recebe mais alunos.</p>
        ) : livres === 0 ? (
          <p className="border-t border-linha pt-4 text-suave">Para incluir mais gente, aumente as vagas em <Link href={`/admin/turmas/${turma.id}/dados`} className="link min-h-0">Dados</Link>.</p>
        ) : (
          <FormAcao acao={adicionarMembro} botao="Colocar na turma" className="space-y-3 border-t border-linha pt-4">
            <input type="hidden" name="cohortId" value={turma.id} />
            <div>
              <label htmlFor="email-membro" className="rotulo">E-mail da conta</label>
              <input id="email-membro" name="email" type="email" required list="sem-turma" autoComplete="off" className="campo" />
              <datalist id="sem-turma">{semTurma.map((p) => <option key={p.email} value={p.email}>{p.nome}</option>)}</datalist>
              <p className="dica">{semTurma.length ? `O campo sugere ${plural(semTurma.length, "aluno com acesso e sem turma", "alunos com acesso e sem turma")}.` : "Todo aluno com acesso já tem turma."}</p>
            </div>
          </FormAcao>
        )}
        {naFila > 0 && !fechada && (
          <p className="text-sm text-alerta">{plural(naFila, "pessoa espera", "pessoas esperam")} por esta turma. <Link href={`/admin/turmas/${turma.id}/espera`} className="link min-h-0">Ver a fila</Link></p>
        )}
      </section>
    </div>
  );
}
