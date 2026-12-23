import { useId, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, CircleHelp, TriangleAlert } from "lucide-react";
import { explicarPedido, NOME_RISCO } from "../../../src/ensino/explicar";

const ICONE = { baixo: CircleCheck, atencao: CircleAlert, alto: TriangleAlert };

/**
 * "Me explica": o que o pedido faz e o risco, decidido aqui no PC, sem IA. Só explica; quem aprova é o aluno, nos botões
 * de sempre. Esc fecha a explicação sem negar o pedido. `children`: os botões Permitir e Negar, na mesma linha.
 */
export function MeExplica({ ferramenta, resumo, pasta, children }: { ferramenta: string; resumo: string; pasta?: string; children: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const id = useId();
  const e = aberto ? explicarPedido(ferramenta, resumo, pasta) : undefined;
  const Icone = e && ICONE[e.risco];
  return (
    <div
      className="me-explica"
      onKeyDown={(ev) => {
        if (ev.key === "Escape" && aberto) {
          ev.stopPropagation();
          ev.preventDefault();
          setAberto(false);
          ev.currentTarget.querySelector<HTMLElement>(".abre-explica")?.focus();
        }
      }}
    >
      <div className="acoes-pedido">
        {children}
        <button type="button" className="botao abre-explica" aria-expanded={aberto} aria-controls={id} onClick={() => setAberto(!aberto)}>
          <CircleHelp size={16} aria-hidden="true" /> Me explica
        </button>
      </div>
      <div id={id} role="region" aria-label="Explicação do pedido" hidden={!aberto}>
        {e && Icone && (
          <div className={`explicacao ${e.risco}`} tabIndex={0}>
            <p className="risco">
              <Icone size={16} aria-hidden="true" /> {NOME_RISCO[e.risco]}
            </p>
            <ul>
              {e.oQue.map((x) => (
                <li key={x}>{x}.</li>
              ))}
            </ul>
            {e.conferir.map((x) => (
              <p key={x} className="conferir">
                {x}
              </p>
            ))}
            <p className="rodape">Explicação feita no seu computador, sem IA. Ela não aprova nada.</p>
          </div>
        )}
      </div>
    </div>
  );
}
