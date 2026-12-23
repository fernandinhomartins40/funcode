import Link from "next/link";
import { Check, Lock } from "lucide-react";
import type { Semana } from "@/server/aluno";

const NOME = { feita: "concluída", atual: "em andamento", aberta: "aberta", fechada: "ainda fechada" };

/**
 * As 12 semanas como 12 portas, no formato do símbolo da marca.
 * Lima: concluída. Roxa com marcador: a de agora. Escura com número: aberta. Só o contorno: fechada.
 */
export function Jornada({ semanas, emTrilha = false }: { semanas: Semana[]; emTrilha?: boolean }) {
  return (
    <ol aria-label="Semanas do curso" className="grid grid-cols-6 gap-x-1.5 gap-y-3 md:grid-cols-12">
      {semanas.map((s) => {
        const porta = (
          <>
            <span
              aria-hidden="true"
              className={`porta grid aspect-[4/5] w-full place-items-center p-[2px] ${
                s.estado === "feita" ? "bg-lima" : s.estado === "atual" ? "bg-lima" : s.estado === "aberta" ? "bg-contorno" : "bg-linha"
              }`}
            >
              <span
                className={`porta grid h-full w-full place-items-center font-titulo text-lg font-extrabold ${
                  s.estado === "feita" ? "bg-lima text-noite" : s.estado === "atual" ? "bg-roxo text-white" : s.estado === "aberta" ? "bg-alto text-texto" : "bg-painel text-fraco"
                }`}
              >
                {s.numero}
              </span>
            </span>
            <span aria-hidden="true" className={`grid h-4 place-items-center ${s.estado === "atual" ? "text-lima" : "text-fraco"}`}>
              {s.estado === "feita" ? <Check className="h-4 w-4 text-lima" /> : s.estado === "fechada" ? <Lock className="h-3.5 w-3.5" /> : s.estado === "atual" ? <span className="h-1.5 w-6 rounded-full bg-lima" /> : null}
            </span>
            <span className="sr-only">
              Semana {s.numero}, {NOME[s.estado]}
              {s.modulo ? `: ${s.modulo.titulo}` : ""}
            </span>
          </>
        );
        return (
          <li key={s.numero}>
            {s.estado === "fechada" && (!emTrilha || !s.modulo) ? (
              <span className="grid gap-1">{porta}</span>
            ) : (
              <Link
                href={emTrilha ? `#semana-${s.numero}` : `/app/trilha#semana-${s.numero}`}
                aria-current={s.estado === "atual" ? "step" : undefined}
                className="grid gap-1 rounded-lg transition-transform hover:-translate-y-0.5"
              >
                {porta}
              </Link>
            )}
          </li>
        );
      })}
    </ol>
  );
}
