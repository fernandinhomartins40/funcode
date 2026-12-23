"use client";

import { startTransition, useEffect, useRef } from "react";

/**
 * O React limpa o formulário depois de uma ação, mesmo quando ela falha.
 * Aqui o envio é feito à mão: os campos ficam, e só são limpos quando dá certo.
 * Uso: `<form action={enviar} {...useEnvio(enviar, estado)}>` (o `action` vale enquanto o JavaScript não carrega).
 */
export function useEnvio(enviar: (dados: FormData) => void, estado: { ok: boolean } | null) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) ref.current?.reset();
  }, [estado]);
  return {
    ref,
    onSubmit(e: React.FormEvent<HTMLFormElement>) {
      e.preventDefault();
      const dados = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
      startTransition(() => enviar(dados));
    },
  };
}
