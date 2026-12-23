import { useLayoutEffect, useRef, useState } from "react";

/** O pedido inteiro, como a IA mandou. Quando não cabe, rola aqui dentro (também pelo teclado) e a tela avisa que há mais. */
export function TextoDoPedido({ texto }: { texto: string }) {
  const caixa = useRef<HTMLElement>(null);
  const [mais, setMais] = useState(false);
  useLayoutEffect(() => {
    const el = caixa.current!;
    const medir = () => setMais(el.scrollHeight > el.clientHeight + 2);
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    medir();
    return () => ro.disconnect();
  }, [texto]);
  return (
    <>
      <code ref={caixa} className="texto-pedido" tabIndex={mais ? 0 : undefined} role={mais ? "group" : undefined} aria-label={mais ? "Texto do pedido" : undefined}>
        {texto}
      </code>
      {mais && <small className="tem-mais">O pedido continua. Role para ler tudo antes de permitir.</small>}
    </>
  );
}
