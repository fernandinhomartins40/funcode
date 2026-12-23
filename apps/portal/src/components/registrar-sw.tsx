"use client";

import { useEffect } from "react";

/** Registra o service worker só em produção. Sem ele o navegador não oferece instalar nem mostra avisos. */
export function RegistrarSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Falha no registro não deve quebrar a aplicação.
    });
  }, []);
  return null;
}
