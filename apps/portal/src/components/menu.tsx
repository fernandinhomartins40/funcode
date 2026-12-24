"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CalendarDays, ClipboardList, House, LayoutDashboard, MonitorSmartphone, ReceiptText, Route, UserRound, Users } from "lucide-react";

const ICONES = { inicio: House, trilha: Route, turma: CalendarDays, avisos: Bell, perfil: UserRound, painel: LayoutDashboard, pessoas: Users, turmas: CalendarDays, aulas: ClipboardList, inscricoes: ReceiptText, acompanhar: MonitorSmartphone };

export type ItemMenu = { href: string; rotulo: string; curto?: string; icone: keyof typeof ICONES; contador?: number; soLateral?: boolean };

/** O mesmo menu em duas formas: coluna no computador, barra de baixo no celular. */
export function Menu({ itens, forma }: { itens: ItemMenu[]; forma: "lateral" | "barra" }) {
  const caminho = usePathname();
  // A raiz da área (o primeiro item) só fica marcada nela mesma.
  const ativo = (href: string, i: number) => (i === 0 ? caminho === href : caminho.startsWith(href)) || (href === "/app/trilha" && caminho.startsWith("/app/licao"));
  const lateral = forma === "lateral";
  return (
    <nav aria-label="Menu" className={lateral ? "grid gap-1" : "grid auto-cols-fr grid-flow-col"}>
      {itens.filter((item) => lateral || !item.soLateral).map((item, i) => {
        const Icone = ICONES[item.icone];
        const aqui = ativo(item.href, i);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={aqui ? "page" : undefined}
            className={
              lateral
                ? `flex min-h-[46px] items-center gap-3 rounded-xl px-3 font-semibold transition-colors ${aqui ? "bg-roxo text-white" : "text-suave hover:bg-alto hover:text-texto"}`
                : `flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 text-[12px] font-semibold ${aqui ? "text-lima" : "text-fraco"}`
            }
          >
            <span className={lateral ? "" : `relative grid h-7 w-12 place-items-center rounded-full ${aqui ? "bg-alto" : ""}`}>
              <Icone aria-hidden="true" className="h-5 w-5" />
              {!lateral && !!item.contador && <span className="absolute -top-1 right-1 h-2.5 w-2.5 rounded-full bg-lima" />}
            </span>
            <span className="truncate">{lateral ? item.rotulo : (item.curto ?? item.rotulo)}</span>
            {!!item.contador && (
              <span className={lateral ? "selo-lima ml-auto" : "sr-only"}>
                {item.contador}
                <span className="sr-only"> não lidos</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
