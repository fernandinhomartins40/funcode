"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type Aba = { href: string; rotulo: string; curto?: string; contador?: number };

/** Abas com endereço próprio. A primeira é a raiz e só fica marcada nela mesma. */
export function Abas({ itens, rotulo }: { itens: Aba[]; rotulo: string }) {
  const caminho = usePathname();
  return (
    <nav aria-label={rotulo} className="nao-imprimir flex justify-between gap-0.5 border-b border-linha sm:justify-start sm:gap-1">
      {itens.map((a) => {
        const aqui = caminho === a.href;
        return (
          <Link
            key={a.href}
            href={a.href}
            scroll={false}
            aria-current={aqui ? "page" : undefined}
            className={`-mb-px inline-flex min-h-[48px] items-center gap-1.5 whitespace-nowrap border-b-[3px] px-1.5 font-titulo text-[13.5px] font-bold sm:px-4 sm:text-[15px] ${aqui ? "border-lima text-texto" : "border-transparent text-fraco hover:text-texto"}`}
          >
            <span className={a.curto ? "sm:hidden" : "hidden"}>{a.curto}</span>
            <span className={a.curto ? "hidden sm:inline" : ""}>{a.rotulo}</span>
            {!!a.contador && <span className={`rounded-full px-1.5 text-[12px] tabular-nums ${aqui ? "bg-lima text-noite" : "bg-alto text-suave"}`}>{a.contador}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
