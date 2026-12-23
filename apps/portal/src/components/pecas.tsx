import Link from "next/link";
import { MapPin, Video } from "lucide-react";
import { iniciais } from "@/lib/texto";

/** Peças visuais sem estado, usadas em todas as áreas. */

export function Cabecalho({ titulo, apoio, voltar, children }: { titulo: string; apoio?: React.ReactNode; voltar?: { href: string; rotulo: string }; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        {voltar && (
          <Link href={voltar.href} className="link -mt-2 text-sm">
            <span aria-hidden="true">←</span> {voltar.rotulo}
          </Link>
        )}
        <h1 className="text-[26px] font-extrabold leading-tight sm:text-[32px]">{titulo}</h1>
        {apoio && <div className="mt-1 text-suave">{apoio}</div>}
      </div>
      {children && <div className="nao-imprimir flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function Vazio({ titulo, imagem, children, nivel: Titulo = "h2" }: { titulo: string; imagem?: "pensativo" | "boas-vindas" | "programando" | "apontando" | "comemorando"; children?: React.ReactNode; nivel?: "h1" | "h2" | "h3" }) {
  return (
    <div className="painel flex flex-col items-center gap-4 p-7 text-center sm:flex-row sm:gap-8 sm:text-left">
      {imagem && <img src={`/arte/codey-${imagem}.webp`} alt="" className="h-36 w-auto shrink-0 sm:h-44" />}
      <div className="max-w-md">
        <Titulo className="text-xl font-bold">{titulo}</Titulo>
        {children && <div className="mt-2 space-y-3 text-suave">{children}</div>}
      </div>
    </div>
  );
}

export function Avatar({ nome, className = "h-9 w-9 text-[13px]" }: { nome: string; className?: string }) {
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-roxo font-titulo font-bold text-white ${className}`}>
      {iniciais(nome)}
    </span>
  );
}

export function Barra({ valor, total, rotulo, className = "h-2" }: { valor: number; total: number; rotulo: string; className?: string }) {
  const pct = total > 0 ? Math.min(100, Math.round((valor / total) * 100)) : 0;
  return (
    <div role="progressbar" aria-label={rotulo} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className={`w-full overflow-hidden rounded-full bg-chao ${className}`}>
      <div className="h-full rounded-full bg-lima" style={{ width: `${pct}%` }} />
    </div>
  );
}

const MES = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" });
const DIA = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" });

/** Folha de calendário de um encontro. O texto completo da data vem ao lado. */
export function BlocoData({ data, destaque = false, apagado = false }: { data: Date; destaque?: boolean; apagado?: boolean }) {
  return (
    <div aria-hidden="true" className={`grid w-14 shrink-0 self-start place-items-center rounded-xl py-1.5 leading-none ${destaque ? "bg-lima text-noite" : "bg-chao text-texto"} ${apagado ? "opacity-60" : ""}`}>
      <span className="text-[11px] font-semibold">{DIA.format(data).replace(".", "")}</span>
      <span className="my-0.5 font-titulo text-2xl font-extrabold">{data.getUTCDate()}</span>
      <span className="text-[11px] font-semibold">{MES.format(data).replace(".", "")}</span>
    </div>
  );
}

/** Onde é o encontro: sala com link ou endereço. */
export function Onde({ modalidade, local, sala, endereco, linkOnline }: { modalidade: string; local?: string | null; sala?: string | null; endereco?: string | null; linkOnline?: string | null }) {
  if (modalidade === "REMOTO") {
    return linkOnline ? (
      <a href={linkOnline} target="_blank" rel="noreferrer" className="link text-sm">
        <Video aria-hidden="true" className="h-4 w-4" /> Entrar na sala online
      </a>
    ) : (
      <p className="flex items-center gap-1.5 text-sm text-fraco">
        <Video aria-hidden="true" className="h-4 w-4" /> Online
      </p>
    );
  }
  const lugar = [local, sala, endereco].filter(Boolean).join(", ");
  return (
    <p className="flex items-start gap-1.5 text-sm text-fraco">
      <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /> {lugar || "Presencial"}
    </p>
  );
}
