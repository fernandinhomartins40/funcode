// Publicar e a conta da Cloudflare, como o servidor local os vê. Aqui só se mostra e se pede.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Andamento, EstadoNuvem, EstadoPublicar } from "../../../src/publicar/tipos";
import { api } from "@/lib/socket";

/** Relê ao abrir, ao voltar para a janela e de tempos em tempos; durante o envio, só o andamento, bem mais rápido. */
export function usePublicar(projetoId: string, visivel: () => boolean) {
  const [estado, setEstado] = useState<EstadoPublicar>();
  const [erro, setErro] = useState("");
  const [escolhida, setEscolhida] = useState<string>();
  const vez = useRef(0);
  const atualizar = useCallback(async (): Promise<void> => {
    const minha = ++vez.current;
    const r = await api<EstadoPublicar>("GET", `/projetos/${projetoId}/publicar${escolhida === undefined ? "" : `?pasta=${encodeURIComponent(escolhida)}`}`);
    if (minha !== vez.current) return;
    if (r.ok) setEstado(r.dados);
    setErro(r.ok ? "" : r.erro);
  }, [projetoId, escolhida]);
  const fase = estado?.andamento?.fase;
  const publicando = !!fase && fase !== "pronto" && fase !== "falhou";
  useEffect(() => void atualizar(), [atualizar]);
  useEffect(() => {
    const t = setInterval(
      () => {
        if (document.hidden || !visivel()) return;
        if (!publicando) return void atualizar();
        void api<Andamento | null>("GET", `/projetos/${projetoId}/publicar/andamento`).then((r) => {
          if (!r.ok || !r.dados) return;
          // Acabou: o estado inteiro vem junto com o resultado, sem mostrar um sem o outro.
          if (r.dados.fase === "pronto" || r.dados.fase === "falhou") return atualizar();
          const andamento = r.dados;
          setEstado((e) => e && { ...e, andamento });
        });
      },
      publicando ? 400 : 5000,
    );
    const foco = () => void (visivel() && atualizar());
    window.addEventListener("focus", foco);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", foco);
    };
  }, [atualizar, publicando, projetoId, visivel]);
  return { estado, erro, escolhida, setEscolhida, atualizar, publicando };
}

export type AcaoDaNuvem = "token" | "conta" | "site" | "cancelar" | "sair";
export function useCloudflare() {
  const [conta, setConta] = useState<EstadoNuvem>();
  const ler = useCallback(async () => {
    const r = await api<EstadoNuvem>("GET", "/cloudflare");
    if (r.ok) setConta(r.dados);
  }, []);
  useEffect(() => void ler(), [ler]);
  const esperando = conta?.fase === "esperando";
  useEffect(() => {
    if (!esperando) return;
    const t = setInterval(() => void ler(), 1500);
    return () => clearInterval(t);
  }, [esperando, ler]);
  /** Devolve o erro para mostrar perto do campo; sem erro, a conta nova já está na tela. */
  const pedir = async (acao: AcaoDaNuvem, corpo: object = {}): Promise<string | undefined> => {
    const r = await api<EstadoNuvem>("POST", `/cloudflare/${acao}`, corpo);
    if (!r.ok) return r.erro;
    setConta(r.dados);
  };
  return { conta, ler, pedir };
}
export type Cloudflare = ReturnType<typeof useCloudflare>;

const numero = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
export const peso = (bytes: number) => (bytes < 1024 ? `${bytes} bytes` : bytes < 1024 * 1024 ? `${numero.format(Math.round(bytes / 1024))} KB` : `${numero.format(bytes / 1024 / 1024)} MB`);
