import { prisma } from "@funcode/db";
import { FormAcao } from "@/components/form-acao";
import { enviarAviso } from "@/server/acoes-admin";
import { exigirAdmin } from "@/server/guardas";

export const metadata = { title: "Enviar aviso" };

export default async function EnviarAvisos() {
  await exigirAdmin();
  const turmas = await prisma.cohort.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true } });
  return (
    <div className="space-y-4">
      <h1 className="titulo-pagina">Enviar aviso</h1>
      <section className="card">
        <FormAcao acao={enviarAviso} botao="Enviar">
          <div>
            <label htmlFor="cohortId" className="rotulo">Para</label>
            <select id="cohortId" name="cohortId" className="campo">
              <option value="">Todos os alunos</option>
              {turmas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="titulo" className="rotulo">Título</label>
            <input id="titulo" name="titulo" required maxLength={120} className="campo" />
          </div>
          <div>
            <label htmlFor="corpo" className="rotulo">Mensagem</label>
            <textarea id="corpo" name="corpo" required maxLength={2000} rows={4} className="campo" />
          </div>
          <label className="flex min-h-[44px] items-center gap-3">
            <input type="checkbox" name="email" className="h-5 w-5 accent-indigo" />
            Mandar também por e-mail
          </label>
        </FormAcao>
      </section>
    </div>
  );
}
