import { useEffect, useState } from "react";
import type { EstadoPortal } from "../../../src/portal/aparelho";
import { api, mostrarErro, ouvirPortal } from "@/lib/socket";

export type { EstadoPortal };
export const ENDERECO_DO_PORTAL = "https://app.funcode.com.br/app/perfil/aparelhos";

/** A ligação com o portal, ao vivo pelo /ws. Quem decide tudo é o servidor local; aqui só se mostra e se pede. */
export function usePortal() {
  const [estado, setEstado] = useState<EstadoPortal | null>(null);
  useEffect(() => ouvirPortal(setEstado), []);
  const pedir = async (acao: "conectar" | "cancelar" | "desconectar" | "tentar" | "missao", corpo?: object) => {
    const r = await api<EstadoPortal>("POST", `/portal/${acao}`, corpo);
    if (r.ok) setEstado(r.dados);
    else mostrarErro(r.erro);
  };
  return { estado, pedir };
}
export type Portal = ReturnType<typeof usePortal>;
