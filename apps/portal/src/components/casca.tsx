import Link from "next/link";
import { LogOut } from "lucide-react";
import type { Papel, SituacaoConta } from "@funcode/db";
import { papelAtivo, temPermissao } from "@funcode/auth/permissao";
import { sair } from "@/server/acoes-conta";
import { PAPEL } from "@/lib/texto";
import { pagamento } from "@/server/configuracao";
import { FaixaDeTeste } from "./faixa-de-teste";
import { Menu, type ItemMenu } from "./menu";
import { Avatar } from "./pecas";

type Area = "/app" | "/professor" | "/admin";

/** Moldura das áreas com login: coluna fixa no computador; topo e barra de baixo no celular. */
export function Casca({ usuario, area, menu, children }: { usuario: { nome: string; papel: Papel; situacao: SituacaoConta }; area: Area; menu: ItemMenu[]; children: React.ReactNode }) {
  const papel = papelAtivo(usuario);
  const areas = [
    { href: "/app", rotulo: "Aluno", pode: true },
    { href: "/professor", rotulo: "Professor", pode: temPermissao(papel, "INSTRUTOR") },
    { href: "/admin", rotulo: "Admin", pode: papel === "ADMIN" },
  ].filter((a) => a.pode);

  const trocaDeArea = areas.length > 1 && (
    <nav aria-label="Áreas" className="flex gap-0.5 rounded-full bg-chao p-1">
      {areas.map((a) => (
        <Link
          key={a.href}
          href={a.href}
          aria-current={a.href === area ? "true" : undefined}
          className={`grid min-h-[36px] flex-auto place-items-center rounded-full px-2 text-[12.5px] font-semibold ${a.href === area ? "bg-alto text-texto" : "text-fraco hover:text-texto"}`}
        >
          {a.rotulo}
        </Link>
      ))}
    </nav>
  );
  const botaoSair = (
    <form action={sair}>
      <button type="submit" aria-label="Sair" title="Sair" className="grid h-11 w-11 place-items-center rounded-xl text-fraco hover:bg-alto hover:text-texto">
        <LogOut aria-hidden="true" className="h-5 w-5" />
      </button>
    </form>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[252px_minmax(0,1fr)]">
      {/* Duas luzes roxas paradas, como no Codey. */}
      <div aria-hidden="true" className="nao-imprimir pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(55%_45%_at_100%_0,rgba(99,57,245,.20),transparent),radial-gradient(45%_40%_at_0_100%,rgba(99,57,245,.12),transparent)]" />
      <a href="#conteudo" className="sr-only z-50 rounded-xl bg-lima px-4 py-3 font-bold text-noite focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Ir para o conteúdo
      </a>

      <aside className="nao-imprimir sticky top-0 hidden h-screen flex-col gap-6 border-r border-linha bg-[#1a1632] p-4 lg:flex">
        <img src="/marca/logo.webp" alt="Fun Code" width={420} height={190} className="ml-1 mt-1 h-14 w-auto self-start" />
        <Menu itens={menu} forma="lateral" />
        <div className="mt-auto grid gap-3">
          {trocaDeArea}
          <div className="flex items-center gap-3 border-t border-linha pt-3">
            <Avatar nome={usuario.nome} />
            <p className="flex-1 leading-tight">
              <span className="block truncate text-sm font-semibold">{usuario.nome}</span>
              <span className="text-[13px] text-fraco">{PAPEL[usuario.papel]}</span>
            </p>
            {botaoSair}
          </div>
        </div>
      </aside>

      <header className="nao-imprimir sticky top-0 z-30 flex min-h-[64px] items-center gap-2 border-b border-linha bg-[#1a1632] px-4 py-2 lg:hidden">
        <img src="/marca/logo.webp" alt="Fun Code" width={420} height={190} className="h-9 w-auto" />
        <div className="ml-auto flex items-center">
          {trocaDeArea}
          {botaoSair}
        </div>
      </header>

      <div>
        {pagamento().modo === "simulado" && <FaixaDeTeste />}
        <main id="conteudo" className="mx-auto w-full max-w-[1180px] px-4 pb-28 pt-5 sm:px-6 lg:px-10 lg:pb-14 lg:pt-8">
          {children}
        </main>
      </div>

      <div className="nao-imprimir fixed inset-x-0 bottom-0 z-30 border-t border-linha bg-[#1a1632] pb-[env(safe-area-inset-bottom)] lg:hidden">
        <Menu itens={menu} forma="barra" />
      </div>
    </div>
  );
}
