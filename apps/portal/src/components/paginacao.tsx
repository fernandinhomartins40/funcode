import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function Paginacao({ pagina, paginas, de, ate, total, endereco }: { pagina: number; paginas: number; de: number; ate: number; total: number; endereco: (pagina: number) => string }) {
  if (paginas < 2) return null;
  const passo = (alvo: number, rotulo: string, Icone: typeof ChevronLeft, antes: boolean) => {
    const conteudo = (
      <>
        {antes && <Icone aria-hidden="true" className="h-4 w-4" />}
        {rotulo}
        {!antes && <Icone aria-hidden="true" className="h-4 w-4" />}
      </>
    );
    return alvo >= 1 && alvo <= paginas ? (
      <Link href={endereco(alvo)} className="btn-secundario px-3">{conteudo}</Link>
    ) : (
      <span aria-disabled="true" className="btn px-3 text-fraco opacity-60">{conteudo}</span>
    );
  };
  return (
    <nav aria-label="Páginas" className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-linha px-1 pt-3">
      <p className="order-first w-full text-center text-sm text-fraco sm:order-none sm:w-auto">
        {de} a {ate} de {total} · página {pagina} de {paginas}
      </p>
      <span className="flex flex-1 justify-between gap-2 sm:flex-none">
        {passo(pagina - 1, "Anterior", ChevronLeft, true)}
        {passo(pagina + 1, "Próxima", ChevronRight, false)}
      </span>
    </nav>
  );
}
