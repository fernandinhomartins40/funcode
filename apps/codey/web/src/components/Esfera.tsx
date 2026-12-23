import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { criarNucleo, type EstadoNucleo } from "@/lib/nucleo";
import { nivelMicrofone, nivelVoz } from "@/lib/nivel";
import type { Anel } from "../../../src/ensino/anel";

/** A esfera em tamanho de coluna, com o anel dos passos. O mesmo desenho da Central. */
export function Esfera({ anel, rotulo, estado = "espera" }: { anel?: Anel; rotulo: string; estado?: EstadoNucleo }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const nucleo = useRef<ReturnType<typeof criarNucleo> | null>(null);
  const [t, setT] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const c = tela.current!;
    nucleo.current = criarNucleo(c, (s) => (s === "ouvindo" ? nivelMicrofone() : (nivelVoz() ?? 0.12)));
    const ro = new ResizeObserver(() => setT({ w: c.clientWidth, h: c.clientHeight }));
    ro.observe(c);
    return () => {
      ro.disconnect();
      nucleo.current?.parar();
    };
  }, []);
  useLayoutEffect(() => {
    if (t.w) nucleo.current?.atualizar({ estado, cx: t.w / 2, cy: t.h / 2, r: Math.min(t.w, t.h) * (anel ? 0.27 : 0.3), linhas: [], anel });
  });
  return <canvas ref={tela} className="esfera" role="img" aria-label={rotulo} />;
}
