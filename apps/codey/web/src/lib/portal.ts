import { useEffect, useState } from "react";
import type { EstadoPortal } from "../../../src/portal/aparelho";
import type { AulaNaTela } from "../../../src/portal/aula";
import { api, mostrarErro, ouvirPortal } from "@/lib/socket";

export type { AulaNaTela, EstadoPortal };
export const ENDERECO_DO_PORTAL = "https://app.funcode.com.br/app/perfil/aparelhos";

/** A ligação com o portal, ao vivo pelo /ws. Quem decide tudo é o servidor local; aqui só se mostra e se pede. */
export function usePortal() {
  const [estado, setEstado] = useState<EstadoPortal | null>(null);
  useEffect(() => ouvirPortal(setEstado), []);
  const pedir = async (acao: "conectar" | "cancelar" | "desconectar" | "tentar" | "missao", corpo?: object) => {
    const r = await api<EstadoPortal>("POST", `/portal/${acao}`, corpo);
    // O estado novo vem só pelo /ws, na ordem certa: a resposta daqui pode chegar depois de uma mudança mais nova e apagá-la.
    if (!r.ok) mostrarErro(r.erro);
  };
  return { estado, pedir };
}
export type Portal = ReturnType<typeof usePortal>;
