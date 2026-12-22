// O que o servidor sabe do primeiro uso (GET /api/inicio): boas-vindas, Git e pasta dos projetos.
import { useCallback, useEffect, useState } from "react";
import type { Inicio } from "../../../src/tipos";
import { api } from "@/lib/socket";

export function useInicio(ligado: boolean) {
  const [inicio, setInicio] = useState<Inicio | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  /** Pede de novo (sem corpo) ou manda uma mudança; a resposta é sempre a situação inteira. */
  const atualizar = useCallback(async (rota = "/inicio", corpo?: object) => {
    const r = await api<Inicio>(corpo ? "POST" : "GET", rota, corpo);
    if (!r.ok) return setErro(r.erro), false;
    setErro(null);
    setInicio(r.dados);
    return true;
  }, []);

  useEffect(() => {
    if (ligado) void atualizar();
  }, [ligado, atualizar]);

  return { inicio, erro, atualizar, pronto: !!inicio || !!erro };
}
export type PrimeiroUso = ReturnType<typeof useInicio>;
