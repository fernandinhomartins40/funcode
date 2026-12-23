import Link from "next/link";
import { notFound } from "next/navigation";
import { concluirLicao } from "@/server/acoes-conta";
import { exigirSessao } from "@/server/guardas";
import { licaoDo } from "@/server/trilha";

export default async function Licao({ params }: { params: Promise<{ id: string }> }) {
  const eu = await exigirSessao();
  const licao = await licaoDo(eu.id, (await params).id);
  if (!licao) notFound();
  // ponytail: só texto corrido. A P3 define o formato da lição a partir de conteudo/semanas.
  const texto = String((licao.conteudo as { texto?: unknown } | null)?.texto ?? "");
  return (
    <article className="card space-y-4">
      <Link href="/app/trilha" className="inline-flex min-h-[44px] items-center text-indigo underline">Voltar à trilha</Link>
      <h1 className="text-2xl font-extrabold">{licao.titulo}</h1>
      {licao.subtitulo && <p className="text-tinta-clara">{licao.subtitulo}</p>}
      <div className="whitespace-pre-line">{texto}</div>
      {licao.concluida ? (
        <p className="selo-cinza">Lição concluída</p>
      ) : (
        <form action={concluirLicao}>
          <input type="hidden" name="id" value={licao.id} />
          <button type="submit" className="btn-primario">Marcar como concluída</button>
        </form>
      )}
    </article>
  );
}
