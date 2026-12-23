import { prisma } from "@funcode/db";
import { exigirAdmin } from "@/server/guardas";

export const metadata = { title: "Histórico" };

export default async function Historico() {
  await exigirAdmin();
  // ponytail: os 100 mais recentes; filtro e páginas quando fizer falta.
  const registros = await prisma.adminAuditLog.findMany({ orderBy: { criadoEm: "desc" }, take: 100 });
  const hora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
  return (
    <div className="space-y-4">
      <h1 className="titulo-pagina">Histórico</h1>
      <div className="card overflow-x-auto">
        {registros.length === 0 ? (
          <p>Nada registrado ainda.</p>
        ) : (
          <table className="tabela">
            <thead><tr><th>Quando</th><th>Quem</th><th>O quê</th><th>Detalhe</th></tr></thead>
            <tbody>
              {registros.map((r) => (
                <tr key={r.id}><td>{hora.format(r.criadoEm)}</td><td>{r.atorNome}</td><td>{r.acao}</td><td>{r.resumo}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
