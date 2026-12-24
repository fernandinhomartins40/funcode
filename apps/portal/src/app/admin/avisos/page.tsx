import { prisma } from "@funcode/db";
import { FormAcao } from "@/components/form-acao";
import { Barra, Cabecalho } from "@/components/pecas";
import { faz, plural } from "@/lib/texto";
import { enviarAviso } from "@/server/acoes-admin";
import { emailLigado } from "@/server/configuracao";
import { exigirAdmin } from "@/server/guardas";

export const metadata = { title: "Enviar aviso" };

export default async function EnviarAvisos() {
  await exigirAdmin();
  const [turmas, enviados, lidos] = await Promise.all([
    prisma.cohort.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true, _count: { select: { membros: true } } } }),
    prisma.notification.groupBy({ by: ["titulo", "autorNome"], where: { assunto: "aviso" }, _count: { _all: true }, _max: { criadoEm: true }, orderBy: { _max: { criadoEm: "desc" } }, take: 8 }),
    prisma.notification.groupBy({ by: ["titulo", "autorNome"], where: { assunto: "aviso", lidoEm: { not: null } }, _count: { _all: true } }),
  ]);
  return (
    <div className="space-y-5">
      <Cabecalho titulo="Avisos" apoio="O recado aparece no portal de quem receber." />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className="painel sm:!p-6">
          <h2 className="titulo-painel mb-4">Novo aviso</h2>
          <FormAcao acao={enviarAviso} botao="Enviar aviso" className="space-y-4">
            <div>
              <label htmlFor="cohortId" className="rotulo">Para</label>
              <select id="cohortId" name="cohortId" className="campo">
                <option value="">Todos os alunos</option>
                {turmas.map((t) => <option key={t.id} value={t.id}>{t.nome} ({plural(t._count.membros, "aluno", "alunos")})</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="titulo" className="rotulo">Título</label>
              <input id="titulo" name="titulo" required maxLength={120} className="campo" />
            </div>
            <div>
              <label htmlFor="corpo" className="rotulo">Mensagem</label>
              <textarea id="corpo" name="corpo" required maxLength={2000} rows={6} className="campo" />
            </div>
            {emailLigado() ? (
              <label className="marcar">
                <input type="checkbox" name="email" /> Mandar também por e-mail
              </label>
            ) : (
              <p className="text-sm text-fraco">O envio por e-mail ainda não está ligado: o aviso sai só no portal.</p>
            )}
          </FormAcao>
        </section>
        <section className="painel">
          <h2 className="titulo-painel mb-3">Enviados</h2>
          {enviados.length === 0 ? (
            <p className="text-suave">Nenhum aviso enviado ainda.</p>
          ) : (
            <ul className="lista">
              {enviados.map((a) => {
                const leram = lidos.find((l) => l.titulo === a.titulo && l.autorNome === a.autorNome)?._count._all ?? 0;
                return (
                  <li key={`${a.titulo} ${a.autorNome}`}>
                    <p className="font-semibold">{a.titulo}</p>
                    <p className="mb-1.5 text-[13px] text-fraco">
                      {faz(a._max.criadoEm)}. Lido por {leram} de {a._count._all}.
                    </p>
                    <Barra valor={leram} total={a._count._all} rotulo={`Leitura de ${a.titulo}`} className="h-1.5" />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
