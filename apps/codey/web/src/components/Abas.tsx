import { useRef, type ReactNode } from "react";

/** Abas de teclado: Tab entra na escolhida, setas trocam, Home e End vão às pontas. */
export function Abas<T extends string>({ nome, aba, onAba, opcoes, children }: { nome: string; aba: T; onAba: (a: T) => void; opcoes: [T, string][]; children?: ReactNode }) {
  const lista = useRef<HTMLDivElement>(null);
  const id = nome.replace(/\W+/g, "-").toLowerCase();
  return (
    <div className="abas-caixa">
      <div
        ref={lista}
        role="tablist"
        aria-label={nome}
        className="abas-lista"
        onKeyDown={(e) => {
          const i = opcoes.findIndex(([o]) => o === aba);
          const alvo = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? opcoes.length - 1 : undefined;
          if (alvo === undefined) return;
          e.preventDefault();
          const n = (alvo + opcoes.length) % opcoes.length;
          onAba(opcoes[n][0]);
          lista.current?.querySelectorAll<HTMLElement>("[role=tab]")[n]?.focus();
        }}
      >
        {opcoes.map(([o, rotulo]) => (
          <button key={o} type="button" role="tab" id={`${id}-${o}`} aria-selected={o === aba} aria-controls={children === undefined ? undefined : `${id}-corpo`} tabIndex={o === aba ? 0 : -1} onClick={() => onAba(o)}>
            {rotulo}
          </button>
        ))}
      </div>
      {children !== undefined && (
        <div role="tabpanel" id={`${id}-corpo`} aria-labelledby={`${id}-${aba}`} className="abas-corpo">
          {children}
        </div>
      )}
    </div>
  );
}
