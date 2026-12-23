import Link from "next/link";
import { prisma } from "@funcode/db";
import { Aviso } from "@/components/aviso";
import { dataLonga, faixaHoraria, proximoEncontro } from "@/lib/datas";
import { exigirSessao } from "@/server/guardas";
import { trilhaDo } from "@/server/trilha";

export const metadata = { title: "Início" };

export default async function InicioDoAluno({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const eu = await exigirSessao();
  const [trilha, encontros, avisos, { erro }] = await Promise.all([
    trilhaDo(eu.id),
    prisma.cohortMeeting.findMany({ where: { cohort: { membros: { some: { userId: eu.id } } } }, include: { cohort: true } }),
    prisma.notification.count({ where: { userId: eu.id, lidoEm: null } }),
    searchParams,
  ]);
  const licoes = trilha.flatMap((c) => c.modulos.filter((m) => m.liberado).flatMap((m) => m.licoes));
  const feitas = licoes.filter((l) => l.concluida).length;
  const proxima = licoes.find((l) => !l.concluida);
  const encontro = proximoEncontro(encontros);

  return (
    <div className="space-y-4">
      {erro === "sem-permissao" && <Aviso>Sua conta não tem acesso àquela área.</Aviso>}
      <h1 className="titulo-pagina">Olá, {eu.nome.split(" ")[0]}</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card">
          <h2 className="text-lg font-bold">Sua trilha</h2>
          {trilha.length === 0 ? (
            <p className="mt-2 text-tinta-clara">Você ainda não tem um curso liberado. Ele aparece aqui depois da matrícula.</p>
          ) : (
            <>
              <p className="mt-2 text-tinta-clara">{feitas} de {licoes.length} lições concluídas.</p>
              <Link href={proxima ? `/app/licao/${proxima.id}` : "/app/trilha"} className="btn-primario mt-3">
                {proxima ? `Continuar: ${proxima.titulo}` : "Ver a trilha"}
              </Link>
            </>
          )}
        </section>
        <section className="card">
          <h2 className="text-lg font-bold">Próximo encontro</h2>
          {encontro ? (
            <p className="mt-2">
              <strong>{encontro.cohort.nome}</strong>
              <br />
              {dataLonga(encontro.data)} {faixaHoraria(encontro.horaInicio, encontro.horaFim)}
            </p>
          ) : (
            <p className="mt-2 text-tinta-clara">Nenhum encontro marcado.</p>
          )}
        </section>
      </div>
      {avisos > 0 && (
        <Link href="/app/notificacoes" className="card block font-bold text-indigo">
          Você tem {avisos} aviso(s) novo(s)
        </Link>
      )}
    </div>
  );
}
