"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { acompanhar } from "@/server/acoes-pagamento";

const CADA_MS = 5_000;

/** Pergunta ao servidor se algo mudou enquanto a pessoa paga, e atualiza a tela. Parado com a aba escondida. */
export function AcompanharPagamento({ id, status, reservaAte }: { id: string; status: string; reservaAte: number | null }) {
  const rota = useRouter();
  useEffect(() => {
    let vivo = true;
    let espera: ReturnType<typeof setTimeout>;
    const olhar = async () => {
      if (!document.hidden) {
        const agora = await acompanhar(id).catch(() => status);
        if (!vivo) return;
        if (agora !== status) return rota.refresh();
      }
      espera = setTimeout(olhar, CADA_MS);
    };
    espera = setTimeout(olhar, CADA_MS);
    const falta = reservaAte ? reservaAte - Date.now() : 0;
    const fim = falta > 0 ? setTimeout(() => rota.refresh(), falta + 1000) : undefined;
    return () => {
      vivo = false;
      clearTimeout(espera);
      clearTimeout(fim);
    };
  }, [id, status, reservaAte, rota]);
  return null;
}
