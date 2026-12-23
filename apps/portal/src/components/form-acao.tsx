"use client";

import { useActionState } from "react";
import type { Resultado } from "@/server/tipos";
import { Aviso } from "./aviso";
import { useEnvio } from "./envio";

/** Formulário de uma ação do servidor, com a resposta dela embaixo. */
export function FormAcao({
  acao,
  botao,
  className = "space-y-3",
  classeBotao = "btn-primario",
  children,
}: {
  acao: (anterior: Resultado | null, dados: FormData) => Promise<Resultado>;
  botao: string;
  className?: string;
  classeBotao?: string;
  children?: React.ReactNode;
}) {
  const [estado, enviar, pendente] = useActionState(acao, null);
  const envio = useEnvio(enviar, estado);
  return (
    <form action={enviar} {...envio} className={className}>
      {children}
      <button type="submit" disabled={pendente} className={classeBotao}>
        {pendente ? "Aguarde…" : botao}
      </button>
      {estado && <Aviso ok={estado.ok}>{estado.mensagem}</Aviso>}
    </form>
  );
}
