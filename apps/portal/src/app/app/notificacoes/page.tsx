import { prisma } from "@funcode/db";
import { AtivarAvisos } from "@/components/ativar-avisos";
import { dataCurta } from "@/lib/datas";
import { marcarComoLidas } from "@/server/acoes-conta";
import { exigirSessao } from "@/server/guardas";
import { chavePublicaPush } from "@/server/push";

export const metadata = { title: "Avisos" };

export default async function Avisos() {
  const eu = await exigirSessao();
  const avisos = await prisma.notification.findMany({ where: { userId: eu.id }, orderBy: { criadoEm: "desc" }, take: 50 });
  return (
    <div className="space-y-4">
      <h1 className="titulo-pagina">Avisos</h1>
      <AtivarAvisos chavePublica={chavePublicaPush()} />
      {avisos.some((a) => !a.lidoEm) && (
        <form action={marcarComoLidas}>
          <button type="submit" className="btn-secundario">Marcar tudo como lido</button>
        </form>
      )}
      {avisos.length === 0 && <p className="card">Nenhum aviso por enquanto.</p>}
      {avisos.map((a) => (
        <article key={a.id} className="card">
          <h2 className="font-bold">
            {a.titulo} {!a.lidoEm && <span className="selo-cinza">Novo</span>}
          </h2>
          <p className="mt-1 whitespace-pre-line">{a.corpo}</p>
          <p className="mt-2 text-sm text-cinza">{dataCurta(a.criadoEm)}</p>
        </article>
      ))}
    </div>
  );
}
