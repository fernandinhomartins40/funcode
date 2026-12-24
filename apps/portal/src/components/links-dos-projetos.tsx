import { ExternalLink, FolderGit2 } from "lucide-react";
import type { LinksDoProjeto } from "@/server/aparelhos";

/** O que o aluno já pôs no ar ou no GitHub. Sem nenhum link, não aparece. */
export function LinksDosProjetos({ projetos }: { projetos: LinksDoProjeto[] }) {
  if (!projetos.length) return null;
  const links = (p: LinksDoProjeto) =>
    [
      { href: p.noAr, texto: "Site", Icone: ExternalLink },
      { href: p.github, texto: "GitHub", Icone: FolderGit2 },
    ].filter((l) => l.href);
  return (
    <section aria-labelledby="seus-projetos" className="painel">
      <h2 id="seus-projetos" className="titulo-painel">Seus projetos</h2>
      <ul className="lista mt-3">
        {projetos.map((p) => (
          <li key={p.id} className="flex items-center gap-x-5">
            <h3 className="flex-1 break-words font-corpo font-semibold">{p.nome}</h3>
            {links(p).map(({ href, texto, Icone }) => (
              <a key={texto} href={href!} target="_blank" rel="noopener noreferrer" className="link shrink-0 text-sm" aria-label={`${texto}: ${p.nome}, abre em outra aba`}>
                <Icone aria-hidden="true" className="h-4 w-4" /> {texto}
              </a>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
