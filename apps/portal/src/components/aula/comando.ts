"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const canal = (id: string) => `funcode-aula-${id}`;

/**
 * Manda um comando da aula. Um de cada vez: enquanto um está no ar, outro toque não faz nada, e o servidor ainda
 * confere de onde o passo parte. Avisa as outras janelas deste computador (o telão) para perguntarem na hora.
 */
export function useComando(encontroId: string, depois: () => unknown) {
  const ocupado = useRef(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  const mandar = useCallback(
    async (corpo: Record<string, unknown>) => {
      if (ocupado.current) return;
      ocupado.current = true;
      setEnviando(true);
      setErro("");
      try {
        const r = await fetch(`/api/aula/${encontroId}/professor`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(8000) });
        if (!r.ok) setErro(((await r.json().catch(() => ({}))) as { erro?: string }).erro ?? "Não foi possível agora. Tente de novo.");
        const b = new BroadcastChannel(canal(encontroId));
        b.postMessage("mudou");
        b.close();
        await depois();
      } catch {
        setErro("Sem conexão. A aula continua no mesmo slide; tente de novo.");
      } finally {
        ocupado.current = false;
        setEnviando(false);
      }
    },
    [encontroId, depois],
  );
  return { mandar, enviando, erro };
}

/** Outra janela mandou um comando. */
export function useAviso(encontroId: string, aoMudar: () => unknown) {
  useEffect(() => {
    const b = new BroadcastChannel(canal(encontroId));
    b.onmessage = () => void aoMudar();
    return () => b.close();
  }, [encontroId, aoMudar]);
}

/** Setas, Page Up, Page Down e espaço: o teclado e o passador de slides. Tecla presa não dispara em série. */
export function useTeclas(acoes: Record<string, () => void>) {
  const atual = useRef(acoes);
  atual.current = acoes;
  useEffect(() => {
    const t = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || alvo.closest("input, textarea, select, dialog")) return;
      // Espaço e Enter em um botão ou link são dele.
      if ((e.key === " " || e.key === "Enter") && alvo.closest("button, a, summary")) return;
      const acao = atual.current[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!acao) return;
      e.preventDefault();
      if (!e.repeat) acao();
    };
    document.addEventListener("keydown", t);
    return () => document.removeEventListener("keydown", t);
  }, []);
}
