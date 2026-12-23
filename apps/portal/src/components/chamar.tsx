"use client";

import { useActionState } from "react";
import type { ResultadoTurma } from "@/server/tipos";
import { Aviso } from "./aviso";

/** Botão "chamar o próximo". Fica montado para a resposta continuar na tela depois que a fila anda. */
export function Chamar({
  acao,
  cohortId,
  fila,
  proximo,
  impedimento,
}: {
  acao: (anterior: ResultadoTurma | null, dados: FormData) => Promise<ResultadoTurma>;
  cohortId: string;
  fila: string;
  proximo: string | null;
  impedimento: string | null;
}) {
  const [estado, enviar, pendente] = useActionState(acao, null);
  return (
    <div className="space-y-3">
      {proximo && !impedimento ? (
        <form action={enviar}>
          <input type="hidden" name="cohortId" value={cohortId} />
          <input type="hidden" name="fila" value={fila} />
          <button type="submit" disabled={pendente} className="btn-primario w-full sm:w-auto">
            {pendente ? "Chamando…" : `Chamar ${proximo}`}
          </button>
        </form>
      ) : (
        impedimento && <p className="text-sm text-fraco">{impedimento}</p>
      )}
      {estado && <Aviso ok={estado.ok}>{estado.mensagem}</Aviso>}
    </div>
  );
}
