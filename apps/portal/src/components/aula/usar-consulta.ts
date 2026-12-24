"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { criarConsulta, type Situacao } from "./conexao";

/** Liga a consulta à tela: aba escondida pergunta menos, e a volta da internet ou da aba pergunta na hora. */
export function useConsulta<T>(url: string, intervalo: number, inicial: T, escondida?: number) {
  const [estado, setEstado] = useState(inicial);
  const [situacao, setSituacao] = useState<Situacao>("ligada");
  const endereco = useRef(url);
  const consulta = useRef<ReturnType<typeof criarConsulta<T>> | null>(null);

  useEffect(() => {
    const c = criarConsulta<T>(
      {
        buscar: (u, init) => fetch(u, init),
        visivel: () => document.visibilityState === "visible",
        sortear: Math.random,
        agendar: (f, ms) => setTimeout(f, ms),
        cancelar: (t) => clearTimeout(t as number),
      },
      { url: () => endereco.current, intervalo, escondida, aoReceber: setEstado, aoMudarSituacao: setSituacao },
    );
    consulta.current = c;
    void c.ligar();
    let espera: number | undefined;
    // Quando o Wi-Fi da sala volta, a turma toda volta junto: um pequeno sorteio espalha os pedidos.
    const voltou = () => (espera = window.setTimeout(() => void c.agora(), Math.random() * 1000));
    const viu = () => document.visibilityState === "visible" && void c.agora();
    const caiu = () => setSituacao("sem-rede");
    window.addEventListener("online", voltou);
    window.addEventListener("offline", caiu);
    document.addEventListener("visibilitychange", viu);
    return () => {
      c.desligar();
      clearTimeout(espera);
      window.removeEventListener("online", voltou);
      window.removeEventListener("offline", caiu);
      document.removeEventListener("visibilitychange", viu);
    };
  }, [intervalo, escondida]);

  useEffect(() => {
    if (endereco.current === url) return;
    endereco.current = url;
    void consulta.current?.agora();
  }, [url]);

  const agora = useCallback(() => consulta.current?.agora() ?? Promise.resolve(), []);
  return { estado, situacao, agora };
}
