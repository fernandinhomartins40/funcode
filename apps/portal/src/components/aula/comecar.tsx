"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { useCallback } from "react";
import { useComando } from "./comando";

/** Escolhe a semana e começa. Aula encerrada da mesma semana volta no slide em que parou. */
export function Comecar({ encontroId, semanas, escolhida, retomar }: { encontroId: string; semanas: { ordem: number; titulo: string }[]; escolhida: number; retomar: number | null }) {
  const [semana, setSemana] = useState(escolhida);
  const rota = useRouter();
  const atualizar = useCallback(() => rota.refresh(), [rota]);
  const { mandar, enviando, erro } = useComando(encontroId, atualizar);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void mandar({ acao: "comecar", semana });
      }}
      className="grid gap-4"
    >
      <div>
        <label htmlFor="semana" className="rotulo">Qual aula vai ser</label>
        <select id="semana" value={semana} onChange={(e) => setSemana(Number(e.target.value))} className="campo">
          {semanas.map((s) => (
            <option key={s.ordem} value={s.ordem}>{s.titulo}</option>
          ))}
        </select>
      </div>
      <p role="status" className="text-sm font-semibold text-perigo empty:hidden">{erro}</p>
      <button type="submit" disabled={enviando} className="btn-primario min-h-[52px] text-base">
        <Play aria-hidden="true" className="h-5 w-5" /> {retomar === semana ? "Retomar a aula" : "Começar a aula"}
      </button>
    </form>
  );
}
