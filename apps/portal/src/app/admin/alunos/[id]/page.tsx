import { notFound } from "next/navigation";
import { prisma } from "@funcode/db";
import { FormAcao } from "@/components/form-acao";
import { dataCurta } from "@/lib/datas";
import { alternarSituacao, definirPapel, encerrarAcesso, liberarAcesso, redefinirSenhaDe } from "@/server/acoes-admin";
import { exigirAdmin } from "@/server/guardas";

export default async function Pessoa({ params }: { params: Promise<{ id: string }> }) {
  await exigirAdmin();
  const { id } = await params;
  const [p, cursos] = await Promise.all([
    prisma.user.findUnique({
      where: { id },
      include: { assinaturas: { include: { plan: true }, orderBy: { criadoEm: "desc" } }, membroTurmas: { include: { cohort: true } } },
    }),
    prisma.course.findMany({ orderBy: { ordem: "asc" } }),
  ]);
  if (!p) notFound();
  const suspensa = p.situacao === "SUSPENSO";
  return (
    <div className="space-y-4">
      <h1 className="titulo-pagina">{p.nome}</h1>
      <p className="text-tinta-clara">
        {p.email}
        {p.telefone ? ` · ${p.telefone}` : ""} · turmas: {p.membroTurmas.map((m) => m.cohort.nome).join(", ") || "nenhuma"}
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card space-y-3">
          <h2 className="text-lg font-bold">Acesso ao curso</h2>
          {p.assinaturas.length === 0 && <p className="text-tinta-clara">Nenhum acesso.</p>}
          {p.assinaturas.map((a) => (
            <form key={a.id} action={encerrarAcesso} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="assinaturaId" value={a.id} />
              <span>{a.plan.nome}: {a.status.toLowerCase()} {a.cicloFimEm ? `até ${dataCurta(a.cicloFimEm)}` : ""}</span>
              {a.status === "ATIVA" && <button type="submit" className="btn-fantasma ml-auto">Encerrar</button>}
            </form>
          ))}
          {cursos.length === 0 ? (
            <p className="text-tinta-clara">Nenhum curso cadastrado.</p>
          ) : (
            <FormAcao acao={liberarAcesso} botao="Liberar por 1 ano">
              <input type="hidden" name="id" value={p.id} />
              <select name="courseId" aria-label="Curso" className="campo">
                {cursos.map((c) => <option key={c.id} value={c.id}>{c.titulo}</option>)}
              </select>
            </FormAcao>
          )}
        </section>
        <section className="card space-y-4">
          <h2 className="text-lg font-bold">Conta</h2>
          <FormAcao acao={definirPapel} botao="Mudar papel" classeBotao="btn-secundario">
            <input type="hidden" name="id" value={p.id} />
            <select key={p.papel} name="papel" defaultValue={p.papel} aria-label="Papel" className="campo">
              <option value="ALUNO">Aluno</option>
              <option value="INSTRUTOR">Instrutor</option>
              <option value="ADMIN">Admin</option>
            </select>
          </FormAcao>
          <FormAcao acao={alternarSituacao} botao={suspensa ? "Reativar acesso" : "Suspender acesso"} classeBotao="btn-secundario">
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="situacao" value={suspensa ? "ATIVO" : "SUSPENSO"} />
          </FormAcao>
          <FormAcao acao={redefinirSenhaDe} botao="Gerar senha provisória" classeBotao="btn-secundario">
            <input type="hidden" name="id" value={p.id} />
          </FormAcao>
        </section>
      </div>
    </div>
  );
}
