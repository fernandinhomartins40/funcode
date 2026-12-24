"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as Ponteiro } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";

const levar = <T,>(lista: T[], de: number, para: number): T[] => {
  if (de === para || de < 0 || para < 0 || de >= lista.length || para >= lista.length) return lista;
  const nova = [...lista];
  nova.splice(para, 0, ...nova.splice(de, 1));
  return nova;
};

/** Ordenar arrastando pela alça (mouse ou dedo), com as setas do teclado na alça, ou com os botões de subir e descer. */
export function Ordenar({ ordem, travado, errado, onOrdem }: { ordem: string[]; travado: boolean; errado: boolean; onOrdem: (nova: string[]) => void }) {
  const [anuncio, setAnuncio] = useState("");
  const [arrastando, setArrastando] = useState<string>();
  const lista = useRef<HTMLOListElement>(null);
  const largar = useRef<() => void>(undefined);
  useEffect(() => () => largar.current?.(), []);
  const contar = (item: string, nova: string[]) => setAnuncio(`${item}: posição ${nova.indexOf(item) + 1} de ${nova.length}`);

  const mover = (i: number, sentido: -1 | 1, botao: "pega" | "subir" | "descer") => {
    const nova = levar(ordem, i, i + sentido);
    if (nova === ordem) return;
    onOrdem(nova);
    contar(ordem[i]!, nova);
    // O foco segue o item; na ponta, o botão daquele sentido sai do teclado e o outro recebe o foco.
    requestAnimationFrame(() => {
      const li = lista.current?.children[i + sentido];
      const alvo = li?.querySelector<HTMLButtonElement>(`[data-botao="${botao}"]`);
      (alvo?.disabled ? li?.querySelector<HTMLButtonElement>(`[data-botao="${botao === "subir" ? "descer" : "subir"}"]`) : alvo)?.focus();
    });
  };
  const teclas = (i: number) => (ev: KeyboardEvent) => {
    if (ev.key !== "ArrowUp" && ev.key !== "ArrowDown") return;
    ev.preventDefault();
    mover(i, ev.key === "ArrowUp" ? -1 : 1, "pega");
  };
  const pegar = (item: string) => (ev: Ponteiro<HTMLButtonElement>) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    ev.currentTarget.focus();
    largar.current?.();
    let atual = ordem;
    // Na janela, e não no botão: o item muda de lugar na página enquanto é arrastado.
    const andar = (m: PointerEvent) => {
      const itens = [...(lista.current?.children ?? [])] as HTMLElement[];
      const para = itens.filter((li) => li.dataset.item !== item && li.getBoundingClientRect().top + li.offsetHeight / 2 < m.clientY).length;
      const nova = levar(atual, atual.indexOf(item), para);
      if (nova === atual) return;
      atual = nova;
      onOrdem(nova);
    };
    const soltar = () => {
      window.removeEventListener("pointermove", andar);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", soltar);
      largar.current = undefined;
      setArrastando(undefined);
      contar(item, atual);
    };
    window.addEventListener("pointermove", andar);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", soltar);
    largar.current = soltar;
    setArrastando(item);
  };

  const seta = "grid h-9 w-11 place-items-center rounded-lg bg-chao enabled:hover:bg-roxo disabled:opacity-30 sm:h-11";
  return (
    <>
      <ol className="grid gap-2" ref={lista}>
        {ordem.map((item, i) => (
          <li
            key={item}
            data-item={item}
            className={`flex min-h-[56px] select-none items-center gap-2 rounded-xl py-1.5 pl-1.5 pr-1.5 sm:gap-3 ${travado ? "!pl-3 bg-lima text-noite" : errado ? "bg-alto shadow-[inset_0_0_0_1.5px_#ff9c9c]" : arrastando === item ? "bg-linha shadow-[inset_0_0_0_2px_#C9FA45]" : "bg-alto"}`}
          >
            {!travado && (
              <button
                type="button"
                data-botao="pega"
                aria-label={`Mover: ${item}. Posição ${i + 1} de ${ordem.length}. Use as setas para cima e para baixo.`}
                onPointerDown={pegar(item)}
                onKeyDown={teclas(i)}
                className="grid h-11 w-8 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-fraco hover:bg-chao hover:text-texto"
              >
                <GripVertical aria-hidden="true" className="h-5 w-5" />
              </button>
            )}
            <span aria-hidden="true" className="w-5 shrink-0 text-center font-titulo font-extrabold">{i + 1}</span>
            <span className="flex-1 leading-6">{item}</span>
            {!travado && (
              <span className="flex shrink-0 flex-col gap-1 sm:flex-row">
                <button type="button" data-botao="subir" aria-label={`Subir: ${item}`} disabled={i === 0} onClick={() => mover(i, -1, "subir")} className={seta}>
                  <ArrowUp aria-hidden="true" className="h-4 w-4" />
                </button>
                <button type="button" data-botao="descer" aria-label={`Descer: ${item}`} disabled={i === ordem.length - 1} onClick={() => mover(i, 1, "descer")} className={seta}>
                  <ArrowDown aria-hidden="true" className="h-4 w-4" />
                </button>
              </span>
            )}
          </li>
        ))}
      </ol>
      <p className="sr-only" aria-live="polite">
        {anuncio}
      </p>
    </>
  );
}
