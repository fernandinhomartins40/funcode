"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Refaz a página de tempos em tempos, só com a aba à vista. O que está digitado nos campos fica. */
export function AtualizarSozinho({ cadaMs = 10_000 }: { cadaMs?: number }) {
  const rota = useRouter();
  useEffect(() => {
    const t = setInterval(() => !document.hidden && rota.refresh(), cadaMs);
    return () => clearInterval(t);
  }, [rota, cadaMs]);
  return null;
}
