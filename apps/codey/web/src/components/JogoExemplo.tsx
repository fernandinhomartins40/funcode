import { useEffect, useRef, useState } from "react";
import { Play, Square } from "lucide-react";
import naveImg from "@/img/nave.webp";
import asteroideImg from "@/img/asteroide.webp";
import type { Valores } from "../../../src/ensino/exemplo";
import { oculta } from "@/lib/nucleo";

const L = 640;
const A = 360;
const imagem = (src: string) => Object.assign(new Image(), { src });

/**
 * O jogo da missão de exemplo. É código do próprio app (não é o projeto de ninguém). Só desenha enquanto se joga:
 * parado, é um quadro fixo. Setas ou arrastar movem a nave; Esc para.
 */
export function JogoExemplo({ valores, onJogar }: { valores: Valores; onJogar?: () => void }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const [jogando, setJogando] = useState(false);
  const [placar, setPlacar] = useState("");
  const v = useRef(valores);
  v.current = valores;
  const jogo = useRef({ x: L / 2, seta: 0, pedras: [] as { x: number; y: number }[] });
  const pintar = useRef(() => {});

  useEffect(() => {
    const c = tela.current!;
    const cx = c.getContext("2d")!;
    const nave = imagem(naveImg);
    const pedra = imagem(asteroideImg);
    pintar.current = () => {
      const g = jogo.current;
      const fundo = cx.createLinearGradient(0, 0, 0, A);
      fundo.addColorStop(0, "#1b1442");
      fundo.addColorStop(1, "#3c1fa0");
      cx.fillStyle = fundo;
      cx.fillRect(0, 0, L, A);
      cx.fillStyle = "rgba(245,243,252,.7)";
      for (let i = 0; i < 40; i++) cx.fillRect((i * i * 37 + i * 149) % L, (i * i * 17 + i * 83) % A, i % 3 ? 1 : 2, i % 3 ? 1 : 2);
      for (const p of g.pedras) cx.drawImage(pedra, p.x - 24, p.y - 24, 48, 48);
      // O rastro sai do fogo da nave (embaixo, à esquerda) e some aos poucos.
      cx.fillStyle = v.current.corDoRastro;
      for (let i = 0; i < 6; i++) {
        cx.globalAlpha = 0.9 - i * 0.14;
        cx.beginPath();
        cx.arc(g.x - 22 - i * 6, A - 36 + i * 6, 6 - i * 0.8, 0, Math.PI * 2);
        cx.fill();
      }
      cx.globalAlpha = 1;
      cx.drawImage(nave, g.x - 30, A - 92, 60, 62);
    };
    nave.onload = pedra.onload = () => pintar.current();
  }, []);

  /** Quantos asteroides o Painel pede, espalhados acima da tela (no começo, já alguns à vista). */
  const ajustar = () => {
    const g = jogo.current;
    const n = v.current.asteroides;
    while (g.pedras.length < n) {
      const i = g.pedras.length;
      g.pedras.push({ x: 40 + ((i * 331 + 57) % (L - 80)), y: 40 + ((i * 131 + 40) % 180) });
    }
    g.pedras.length = n;
  };
  useEffect(() => {
    if (jogando) return;
    ajustar();
    pintar.current();
  });

  useEffect(() => {
    if (!jogando) return;
    const g = jogo.current;
    g.x = L / 2;
    g.seta = 0;
    g.pedras = [];
    ajustar();
    g.pedras.forEach((p, i) => (p.y = -40 - (i * A) / g.pedras.length));
    let id = 0;
    let antes = performance.now();
    let pontos = 0;
    const quadro = (agora: number) => {
      const dt = oculta() ? 0 : Math.min(0.05, (agora - antes) / 1000);
      antes = agora;
      ajustar();
      g.x = Math.max(30, Math.min(L - 30, g.x + g.seta * 320 * dt));
      pontos += dt;
      let bateu = false;
      for (const p of g.pedras) {
        p.y += v.current.velocidade * dt;
        if (p.y > A + 30) (p.y = -30), (p.x = 40 + Math.random() * (L - 80));
        if (Math.hypot(p.x - g.x, p.y - (A - 61)) < 42) bateu = true;
      }
      pintar.current();
      setPlacar(`Pontos: ${Math.floor(pontos * 10)}`);
      if (bateu) {
        setPlacar(`Bateu. Pontos: ${Math.floor(pontos * 10)}`);
        return setJogando(false);
      }
      id = requestAnimationFrame(quadro);
    };
    id = requestAnimationFrame(quadro);
    return () => cancelAnimationFrame(id);
  }, [jogando]); // eslint-disable-line react-hooks/exhaustive-deps

  const arrastar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!jogando || !e.buttons) return;
    const r = e.currentTarget.getBoundingClientRect();
    jogo.current.x = ((e.clientX - r.left) / r.width) * L;
  };
  return (
    <div className="jogo">
      <div className="jogo-tela">
        <canvas
          ref={tela}
          width={L}
          height={A}
          tabIndex={jogando ? 0 : -1}
          role="img"
          aria-label="Prévia do jogo de exemplo: uma nave desviando de asteroides. Setas movem a nave, Esc para."
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") (jogo.current.seta = e.key === "ArrowLeft" ? -1 : 1), e.preventDefault();
            else if (e.key === "Escape") e.stopPropagation(), setJogando(false);
          }}
          onKeyUp={() => (jogo.current.seta = 0)}
          onBlur={() => (jogo.current.seta = 0)}
          onPointerDown={arrastar}
          onPointerMove={arrastar}
        />
      </div>
      <div className="jogo-barra">
        <button
          type="button"
          className={`botao${jogando ? "" : " claro"}`}
          onClick={() => {
            setJogando(!jogando);
            if (!jogando) {
              onJogar?.();
              requestAnimationFrame(() => tela.current?.focus());
            }
          }}
        >
          {jogando ? <Square size={14} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />} {jogando ? "Parar" : "Jogar"}
        </button>
        <span className="placar" role="status">
          {placar}
        </span>
      </div>
    </div>
  );
}
