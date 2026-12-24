"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Maximize, QrCode, Vote, WifiOff } from "lucide-react";
import type { SlidePublico } from "@funcode/db/roteiro";
import { useAviso, useComando, useTeclas } from "./comando";
import { Convite, Palco, type Entrada } from "./palco";
import type { EstadoDoTelao } from "./tipos";
import { useConsulta } from "./usar-consulta";

/** A tela do projetor. Só o slide; os comandos aparecem com o mouse e o teclado vale o tempo todo. */
export function Telao({ encontroId, sessao, slides, inicial, entrada }: { encontroId: string; sessao: string | null; slides: SlidePublico[]; inicial: EstadoDoTelao; entrada: Entrada }) {
  const { estado, situacao, agora } = useConsulta<EstadoDoTelao>(`/api/aula/${encontroId}/telao`, 1000, inicial, 3000);
  const { mandar, erro } = useComando(encontroId, agora);
  useAviso(encontroId, agora);
  const rota = useRouter();
  const [mexendo, setMexendo] = useState(false);
  const [convite, setConvite] = useState(false);

  // Aula começou, ou passou para outra: os slides vêm do servidor de novo.
  const daVez = "sessao" in estado ? (estado.sessao ?? null) : null;
  useEffect(() => {
    if (daVez && daVez !== sessao) rota.refresh();
  }, [daVez, sessao, rota]);

  useEffect(() => {
    let fim: number | undefined;
    const viu = () => {
      setMexendo(true);
      clearTimeout(fim);
      fim = window.setTimeout(() => setMexendo(false), 2500);
    };
    window.addEventListener("pointermove", viu);
    return () => {
      window.removeEventListener("pointermove", viu);
      clearTimeout(fim);
    };
  }, []);

  const vivo = estado.situacao === "ao-vivo" && estado.sessao === sessao ? estado : null;
  const slide = vivo && slides[vivo.passo - 1];
  const andar = (d: number) => vivo && void mandar({ acao: "ir", sessao: vivo.sessao, de: vivo.passo, para: vivo.passo + d });
  const votacao = () =>
    vivo?.votacao && vivo.votacao.situacao !== "encerrada" && void mandar({ acao: vivo.votacao.situacao === "aberta" ? "encerrar-votacao" : "abrir-votacao", sessao: vivo.sessao, passo: vivo.passo });
  const cheia = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());

  useTeclas({
    ArrowRight: () => andar(1),
    PageDown: () => andar(1),
    " ": () => andar(1),
    ArrowLeft: () => andar(-1),
    PageUp: () => andar(-1),
    v: votacao,
    f: cheia,
    q: () => setConvite((x) => !x),
    Escape: () => setConvite(false),
  });

  return (
    <main className={`fixed inset-0 z-40 grid place-items-center overflow-hidden bg-noite ${mexendo ? "" : "cursor-none"}`}>
      <div style={{ width: "min(100vw, 100vh * 16 / 9)" }} className="relative">
        {slide ? (
          <Palco slide={slide} votacao={vivo.votacao} numero={vivo.passo} total={slides.length} entrada={entrada} />
        ) : (
          <div className="palco">
            <div className="quadro items-center justify-center !flex-row" style={{ gap: "calc(var(--u) * 72)", paddingBottom: "calc(var(--u) * 40)" }}>
              <div style={{ maxWidth: "calc(var(--u) * 640)" }}>
                <img src="/marca/logo.webp" alt="Fun Code" width={420} height={190} style={{ height: "calc(var(--u) * 110)", width: "auto", marginBottom: "calc(var(--u) * 36)" }} />
                <h1 className="font-extrabold" style={{ fontSize: "calc(var(--u) * 58)", lineHeight: 1.1 }}>{estado.situacao === "encerrada" ? "Fim da aula de hoje" : "A aula já vai começar"}</h1>
                <p className="text-suave" style={{ marginTop: "calc(var(--u) * 20)" }}>{estado.situacao === "encerrada" ? "O resumo está no seu celular, com o que fazer em casa." : "Aponte a câmera do celular e entre com a sua conta."}</p>
              </div>
              <Convite entrada={entrada} />
            </div>
          </div>
        )}
        {convite && slide && (
          <div className="palco !absolute inset-0 !bg-noite/95">
            <div className="quadro items-center justify-center">
              <Convite entrada={entrada} />
              <p className="text-fraco" style={{ marginTop: "calc(var(--u) * 24)", fontSize: "calc(var(--u) * 22)" }}>Aperte Q para voltar ao slide.</p>
            </div>
          </div>
        )}
      </div>

      <p role="status" className="absolute right-3 top-3">
        {(situacao !== "ligada" || erro) && (
          <span className="flex items-center gap-2 rounded-full bg-alto px-4 py-2 text-sm font-semibold text-alerta">
            <WifiOff aria-hidden="true" className="h-4 w-4" /> {situacao === "sair" ? "Entre de novo" : erro || "Sem conexão"}
          </span>
        )}
      </p>

      <div
        role="toolbar"
        aria-label="Comandos do telão"
        className={`absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-2xl bg-alto p-1.5 shadow-xl transition-opacity focus-within:opacity-100 ${mexendo ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        <button type="button" onClick={(e) => e.detail < 2 && andar(-1)} disabled={!vivo || vivo.passo <= 1} aria-label="Slide anterior" className="btn-fantasma"><ChevronLeft aria-hidden="true" className="h-5 w-5" /></button>
        <button type="button" onClick={(e) => e.detail < 2 && andar(1)} disabled={!vivo || vivo.passo >= slides.length} aria-label="Próximo slide" className="btn-primario"><ChevronRight aria-hidden="true" className="h-5 w-5" /></button>
        {vivo?.votacao && vivo.votacao.situacao !== "encerrada" && (
          <button type="button" onClick={(e) => e.detail < 2 && votacao()} className="btn-fantasma whitespace-nowrap"><Vote aria-hidden="true" className="h-5 w-5" /> {vivo.votacao.situacao === "aberta" ? "Encerrar votação" : "Abrir votação"}</button>
        )}
        <button type="button" onClick={() => setConvite((x) => !x)} aria-pressed={convite} className="btn-fantasma whitespace-nowrap"><QrCode aria-hidden="true" className="h-5 w-5" /> Como entrar</button>
        <button type="button" onClick={cheia} className="btn-fantasma whitespace-nowrap"><Maximize aria-hidden="true" className="h-5 w-5" /> Tela cheia</button>
      </div>
    </main>
  );
}
