import { useEffect, useRef, useState } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import type { EstadoPainel } from "../../../src/ensino/tipos";
import type { Oficina } from "@/lib/oficina";

/** O pedido que ensina a IA a criar um painel: os dois arquivos, no formato que o Codey lê. */
export const PEDIDO_DE_PAINEL = `Quero um Painel para este projeto. Crie dois arquivos, sem mudar o que o projeto faz:
1. ajustes.js, com os valores que eu posso querer mudar, um por linha e com um comentário, no formato const nome = valor; (sem export). Carregue com <script src="ajustes.js"></script> antes dos outros scripts e use esses nomes no código.
2. painel.json, assim: {"versao":1,"controles":[{"chave":"nome","rotulo":"Nome curto","explicacao":"O que muda","tipo":"numero","minimo":1,"maximo":10,"passo":1}]}. Os tipos são numero, cor (#rrggbb), texto (com tamanhoMaximo), liga-desliga e escolha (com opcoes).`;

/** Linhas do ajustes.js que acabaram de mudar, por controle. */
export function useAcesas(controles: EstadoPainel["controles"]) {
  const antes = useRef<Map<string, string>>(undefined);
  const [acesas, setAcesas] = useState<Set<string>>(new Set());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const agora = new Map(controles.filter((c) => c.codigo !== undefined).map((c) => [c.chave, JSON.stringify(c.valor ?? c.codigo)]));
    const novas = antes.current ? [...agora].filter(([k, v]) => antes.current!.has(k) && antes.current!.get(k) !== v).map(([k]) => k) : [];
    antes.current = agora;
    if (!novas.length) return;
    setAcesas((s) => new Set([...s, ...novas]));
    for (const k of novas) {
      clearTimeout(timers.current.get(k));
      timers.current.set(k, setTimeout(() => setAcesas((s) => new Set([...s].filter((x) => x !== k))), 3500));
    }
  }, [controles]);
  return acesas;
}

const HEX = /^#[0-9a-f]{6}$/i;

export function Painel({ oficina, onPedir }: { oficina: Oficina; onPedir: (texto: string) => void }) {
  const p = oficina.dados!.painel;
  const acesas = useAcesas(p.controles);
  if (p.painel !== "ok")
    return (
      <div className="painel-vazio">
        <h2>{p.painel === "sem" ? "Este projeto ainda não tem um Painel" : "O Painel não conseguiu ler o projeto"}</h2>
        <p>{p.aviso ?? "O Painel muda valores do projeto sem você escrever código. Ele precisa de dois arquivos: ajustes.js, com os valores, e painel.json, que diz quais controles mostrar."}</p>
        <button type="button" className="botao claro" onClick={() => onPedir(p.painel === "sem" ? PEDIDO_DE_PAINEL : `O painel.json deste projeto está com problema: ${p.aviso} Conserte o arquivo sem mudar o resto.`)}>
          {p.painel === "sem" ? "Pedir um Painel para a IA" : "Pedir para a IA consertar"}
        </button>
        <p className="guia-nota">O pedido vai para a conversa. Nada é enviado antes de você mandar.</p>
      </div>
    );
  return (
    <div className="painel-projeto">
      <header>
        <h2>Painel</h2>
        <p>Cada controle escreve em uma linha do ajustes.js.</p>
      </header>
      {p.ajustes !== "ok" && (
        <p className="painel-alerta" role="status">
          <TriangleAlert size={16} aria-hidden="true" /> {p.ajustes === "sem" ? "Falta o arquivo ajustes.js, onde ficam os valores." : `O ajustes.js tem um erro de escrita perto da linha ${p.linhaDoErro}. Os controles voltam quando ele for consertado.`}
        </p>
      )}
      {p.desfeitos.map((d) => (
        <div key={d.chave} className="painel-alerta desfeito" role="status">
          <RotateCcw size={16} aria-hidden="true" />
          <p>
            A IA ou outro programa gravou o ajustes.js e <b>{d.rotulo}</b> voltou ao valor de antes.
          </p>
          <button type="button" className="botao claro" onClick={() => oficina.mudar(d.chave, d.valor)}>
            Colocar o meu de novo
          </button>
          <button type="button" className="ligacao" onClick={() => void oficina.dispensar(d.chave)}>
            Deixar assim
          </button>
        </div>
      ))}
      <ul>
        {p.controles.map((c) => (
          <Controle key={c.chave} c={c} oficina={oficina} aceso={acesas.has(c.chave)} />
        ))}
      </ul>
    </div>
  );
}

function Controle({ c, oficina, aceso }: { c: EstadoPainel["controles"][number]; oficina: Oficina; aceso: boolean }) {
  const valor = Object.hasOwn(oficina.rascunho, c.chave) ? oficina.rascunho[c.chave] : c.valor;
  const id = `ctl-${c.chave}`;
  const sobre = { id, disabled: c.travado, "aria-describedby": `${id}-sobre${c.problema ? ` ${id}-problema` : ""}` };
  let campo;
  if (c.tipo === "numero") {
    const n = typeof valor === "number" ? valor : c.minimo;
    campo = <input {...sobre} type="range" min={c.minimo} max={c.maximo} step={c.passo} value={n} style={{ "--cheio": `${Math.max(0, Math.min(100, ((n - c.minimo) / (c.maximo - c.minimo)) * 100))}%` } as React.CSSProperties} onChange={(e) => oficina.mudar(c.chave, Number(e.target.value), 180)} />;
  } else if (c.tipo === "cor") {
    campo = <input {...sobre} type="color" value={typeof valor === "string" && HEX.test(valor) ? valor.toLowerCase() : "#000000"} onChange={(e) => oficina.mudar(c.chave, e.target.value, 180)} />;
  } else if (c.tipo === "texto") {
    campo = <input {...sobre} className="campo" type="text" maxLength={c.tamanhoMaximo} autoComplete="off" spellCheck={false} value={typeof valor === "string" ? valor : ""} onChange={(e) => oficina.mudar(c.chave, e.target.value, 600)} />;
  } else if (c.tipo === "liga-desliga") {
    campo = <input {...sobre} type="checkbox" role="switch" className="chave-liga" checked={valor === true} onChange={(e) => oficina.mudar(c.chave, e.target.checked)} />;
  } else if (c.tipo === "escolha") {
    campo = (
      <div className="segmentos" role="radiogroup" aria-labelledby={`${id}-rotulo`} aria-describedby={sobre["aria-describedby"]}>
        {c.opcoes.map((o) => (
          <label key={o} data-marcada={o === valor}>
            <input type="radio" name={id} checked={o === valor} disabled={c.travado} onChange={() => oficina.mudar(c.chave, o)} />
            {o}
          </label>
        ))}
      </div>
    );
  }
  const mostra = c.tipo === "numero" ? (typeof valor === "number" ? valor : "?") : c.tipo === "liga-desliga" ? (valor === true ? "Ligado" : "Desligado") : c.tipo === "cor" ? String(valor ?? "?") : undefined;
  return (
    <li className={`controle-projeto tipo-${c.tipo}${c.travado ? " travado" : ""}`}>
      <div className="controle-topo">
        {c.tipo === "escolha" ? (
          <span id={`${id}-rotulo`}>{c.rotulo}</span>
        ) : (
          <label htmlFor={id}>{c.rotulo}</label>
        )}
        {mostra !== undefined && <output htmlFor={id}>{mostra}</output>}
        {(c.tipo === "cor" || c.tipo === "liga-desliga") && campo}
      </div>
      {c.tipo !== "cor" && c.tipo !== "liga-desliga" && campo}
      <p id={`${id}-sobre`} className="controle-sobre">
        {c.explicacao}
      </p>
      {c.problema && (
        <p id={`${id}-problema`} className="controle-problema">
          <TriangleAlert size={14} aria-hidden="true" /> {c.problema}
        </p>
      )}
      {c.codigo !== undefined && (
        <code className={`linha-ajuste${aceso ? " acesa" : ""}`} aria-label={`Linha ${c.linha} do ajustes.js${aceso ? ", acabou de mudar" : ""}`}>
          <i aria-hidden="true">{c.linha}</i>
          <span>{c.codigo.trim()}</span>
          {aceso && <em>mudou</em>}
        </code>
      )}
    </li>
  );
}
