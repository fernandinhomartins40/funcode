"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function Copiar({ texto, rotulo = "Copiar", className = "btn-secundario min-h-[40px] px-3.5 text-sm" }: { texto: string; rotulo?: string; className?: string }) {
  const [estado, setEstado] = useState<"" | "ok" | "falhou">("");
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setEstado("ok");
    } catch {
      setEstado("falhou");
    }
    setTimeout(() => setEstado(""), 2500);
  }
  return (
    <button type="button" onClick={copiar} className={className}>
      {estado === "ok" ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
      <span aria-live="polite">{estado === "ok" ? "Copiado" : estado === "falhou" ? "Selecione e copie" : rotulo}</span>
    </button>
  );
}
