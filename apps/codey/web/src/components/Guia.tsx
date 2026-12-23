import { useEffect, useState } from "react";
import { Check, Copy, Lightbulb } from "lucide-react";
import type { MissaoNaTela } from "@/lib/ensino";

/**
 * O guia da missão: o passo de agora, o motivo e os outros passos. Enquanto a missão é de exemplo, nada é conferido e a
 * tela diz isso. `onUsarPedido`: na conversa de um projeto, o pedido pronto vai para o campo (sem enviar).
 */
export function Guia({ m, onUsarPedido }: { m: MissaoNaTela; onUsarPedido?: (texto: string) => void }) {
  const { missao, passo, irPara } = m;
  const p = missao.passos[passo];
  const [dica, setDica] = useState(false);
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    setDica(false);
    setCopiado(false);
  }, [passo]);
  return (
    <section className="guia" aria-label={`Guia da missão de exemplo: ${missao.titulo}`}>
      <p className="guia-topo">
        <span className="selo-exemplo">Exemplo</span>
        {missao.titulo}
      </p>
      <p className="guia-conta" role="status">
        Passo {passo + 1} de {missao.passos.length}
      </p>
      <h2>{p.titulo}</h2>
      <p>{p.fazer}</p>
      <p className="porque">
        <b>Por quê:</b> {p.porque}
      </p>
      {p.pedidoPronto && (
        <div className="pedido-pronto">
          <p>{p.pedidoPronto}</p>
          {onUsarPedido ? (
            <button type="button" className="botao" onClick={() => onUsarPedido(p.pedidoPronto!)}>
              Levar para a conversa
            </button>
          ) : (
            <button type="button" className="botao" onClick={() => void navigator.clipboard.writeText(p.pedidoPronto!).then(() => setCopiado(true))}>
              {copiado ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />} {copiado ? "Copiado" : "Copiar pedido"}
            </button>
          )}
        </div>
      )}
      <button type="button" className="ligacao" aria-expanded={dica} onClick={() => setDica(!dica)}>
        <Lightbulb size={15} aria-hidden="true" /> {dica ? "Esconder a dica" : "Ver uma dica"}
      </button>
      {dica && <p className="dica-passo">{p.dica}</p>}
      <ol className="passos-guia" aria-label="Passos da missão">
        {missao.passos.map((x, i) => (
          <li key={x.titulo}>
            <button type="button" aria-current={i === passo ? "step" : undefined} onClick={() => irPara(i)}>
              <span className="num" aria-hidden="true">
                {i + 1}
              </span>
              {x.titulo}
            </button>
          </li>
        ))}
      </ol>
      <p className="guia-nota">Neste exemplo os passos não são conferidos. A conferência chega depois.</p>
    </section>
  );
}
