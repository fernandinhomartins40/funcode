import { type ReactNode } from "react";

/** Uma linha de ajuste: o que é, em palavras simples, e o controle à direita. */
export const Ajuste = ({ titulo, texto, children, embaixo }: { titulo: ReactNode; texto?: ReactNode; children?: ReactNode; embaixo?: ReactNode }) => (
  <div className="ajuste">
    <div className="ajuste-linha">
      <div>
        <b>{titulo}</b>
        {texto && <p>{texto}</p>}
      </div>
      {children}
    </div>
    {embaixo}
  </div>
);

export const Chaveta = ({ ligada, nome, onMudar }: { ligada: boolean; nome: string; onMudar: (ligada: boolean) => void }) => (
  <button type="button" role="switch" aria-checked={ligada} aria-label={nome} className="chaveta" onClick={() => onMudar(!ligada)}>
    <i />
  </button>
);
