import Link from "next/link";
import { exigirSessao } from "@/server/guardas";
import { trilhaDo } from "@/server/trilha";

export const metadata = { title: "Trilha" };

export default async function Trilha() {
  const eu = await exigirSessao();
  const cursos = await trilhaDo(eu.id);
  return (
    <div className="space-y-6">
      <h1 className="titulo-pagina">Trilha</h1>
      {cursos.length === 0 && <p className="card">Você ainda não tem um curso liberado.</p>}
      {cursos.map((c) => (
        <section key={c.id} className="space-y-3">
          <h2 className="text-xl font-extrabold">{c.titulo}</h2>
          {c.modulos.length === 0 && <p className="card">O conteúdo das semanas ainda não foi publicado.</p>}
          {c.modulos.map((m) => (
            <div key={m.id} className="card">
              <h3 className="font-bold">
                {m.titulo} {!m.liberado && <span className="selo-cinza">Não incluído</span>}
              </h3>
              <ul className="mt-2 divide-y divide-borda">
                {m.licoes.map((l) => (
                  <li key={l.id} className="flex min-h-[44px] flex-wrap items-center gap-2">
                    {m.liberado ? (
                      <Link href={`/app/licao/${l.id}`} className="py-2 text-indigo underline">{l.titulo}</Link>
                    ) : (
                      <span>{l.titulo}</span>
                    )}
                    <span className="ml-auto text-sm text-cinza">{l.concluida ? "Concluída" : `${l.tempoEstimado} min`}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
