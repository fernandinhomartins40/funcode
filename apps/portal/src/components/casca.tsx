import Link from "next/link";
import type { Papel } from "@funcode/db";
import { temPermissao } from "@funcode/auth/permissao";
import { sair } from "@/server/acoes-conta";

type Item = { href: string; rotulo: string };

/** Topo, menu e conteúdo das áreas com login. */
export function Casca({ usuario, menu, children }: { usuario: { nome: string; papel: Papel }; menu: Item[]; children: React.ReactNode }) {
  const areas = [
    { href: "/app", rotulo: "Aluno", pode: true },
    { href: "/professor", rotulo: "Professor", pode: temPermissao(usuario.papel, "INSTRUTOR") },
    { href: "/admin", rotulo: "Admin", pode: usuario.papel === "ADMIN" },
  ].filter((a) => a.pode);
  return (
    <div className="min-h-screen">
      <header className="nao-imprimir bg-tinta text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
          <img src="/marca/logo.webp" alt="Fun Code" className="h-10 w-auto" />
          {areas.length > 1 &&
            areas.map((a) => (
              <Link key={a.href} href={a.href} className="inline-flex min-h-[44px] items-center text-sm text-borda hover:text-lima">
                {a.rotulo}
              </Link>
            ))}
          <span className="ml-auto hidden text-sm sm:inline">{usuario.nome}</span>
          <form action={sair} className="ml-auto sm:ml-0">
            <button type="submit" className="min-h-[44px] rounded-md px-3 font-titulo text-sm font-bold text-lima hover:underline">
              Sair
            </button>
          </form>
        </div>
        <nav aria-label="Menu" className="mx-auto flex max-w-5xl flex-wrap gap-1 px-2 pb-2">
          {menu.map((i) => (
            <Link key={i.href} href={i.href} className="inline-flex min-h-[44px] items-center rounded-md px-3 text-sm font-bold hover:bg-white/10">
              {i.rotulo}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
