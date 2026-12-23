import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, X } from "lucide-react";
import comemorando from "@/img/comemorando.webp";
import pensativo from "@/img/pensativo.webp";
import apontando from "@/img/apontando.webp";
import { Esfera } from "./Esfera";
import { corrigir, embaralhar, mover, type Resposta } from "../../../src/ensino/exercicios";
import type { Exercicio } from "../../../src/ensino/tipos";

const NOME: Record<Exercicio["tipo"], string> = { "caca-ao-erro": "Caça ao erro", "preveja-o-resultado": "Preveja o resultado", complete: "Complete", ordene: "Ordene" };

/**
 * Os quatro tipos de exercício no formato de packages/contratos. O acerto vale só enquanto o app está aberto: a E3 traz
 * os exercícios do conteúdo e guarda as respostas.
 */
export function Exercicios({ exercicios }: { exercicios: Exercicio[] }) {
  const [atual, setAtual] = useState(0);
  const [acertos, setAcertos] = useState<number[]>([]);
  const titulo = useRef<HTMLHeadingElement>(null);
  const e = exercicios[atual];
  const ir = (n: number) => {
    setAtual(n);
    requestAnimationFrame(() => titulo.current?.focus({ preventScroll: true }));
  };
  return (
    <main className="exercicios">
      <nav className="exercicios-lista" aria-label="Exercícios">
        <Esfera anel={{ total: exercicios.length, atual, feitos: acertos }} rotulo={`Codey. ${acertos.length} de ${exercicios.length} exercícios certos`} />
        <p className="guia-conta" role="status">
          {acertos.length} de {exercicios.length} certos
        </p>
        <ol className="passos-guia">
          {exercicios.map((x, i) => (
            <li key={x.id}>
              <button type="button" aria-current={i === atual ? "step" : undefined} onClick={() => ir(i)}>
                <span className={`num${acertos.includes(i) ? " feito" : ""}`} aria-hidden="true">
                  {acertos.includes(i) ? <Check size={13} /> : i + 1}
                </span>
                {NOME[x.tipo]}
                {acertos.includes(i) && <span className="sr-only"> (certo)</span>}
              </button>
            </li>
          ))}
        </ol>
        <p className="guia-nota">Cada acerto acende um arco da esfera.</p>
      </nav>

      <section className="exercicio" aria-labelledby="exercicio-titulo">
        <div className="exercicio-dentro">
          <p className="guia-topo">
            <span className="selo-exemplo">Exemplo</span>Exercício {atual + 1} de {exercicios.length}
          </p>
          <h1 id="exercicio-titulo" ref={titulo} tabIndex={-1}>
            {NOME[e.tipo]}
          </h1>
          <Um
            key={e.id}
            e={e}
            onCerto={() => setAcertos((a) => (a.includes(atual) ? a : [...a, atual]))}
            onProximo={atual < exercicios.length - 1 ? () => ir(atual + 1) : undefined}
          />
          <p className="guia-nota">Os exercícios das aulas chegam depois. O acerto não é guardado.</p>
        </div>
        <img className="mascote" src={apontando} alt="" />
      </section>
    </main>
  );
}

function Um({ e, onCerto, onProximo }: { e: Exercicio; onCerto: () => void; onProximo?: () => void }) {
  const [escolha, setEscolha] = useState<number | string>();
  const [ordem, setOrdem] = useState(() => (e.tipo === "ordene" ? embaralhar(e.itens, e.id) : []));
  const [certo, setCerto] = useState<boolean>();
  const [anuncio, setAnuncio] = useState("");
  const lista = useRef<HTMLOListElement>(null);
  const conferir = (resposta: Resposta) => {
    const ok = corrigir(e, resposta);
    setCerto(ok);
    if (ok) onCerto();
  };
  const escolher = (x: number | string) => {
    setEscolha(x);
    setCerto(undefined);
  };
  const levar = (i: number, sentido: -1 | 1) => {
    const nova = mover(ordem, i, sentido);
    if (nova === ordem) return;
    setOrdem(nova);
    setCerto(undefined);
    setAnuncio(`${ordem[i]}: posição ${i + sentido + 1} de ${nova.length}`);
    // O foco segue o item; na ponta, o botão daquele sentido some do teclado e o outro recebe o foco.
    requestAnimationFrame(() => {
      const botoes = lista.current?.children[i + sentido]?.querySelectorAll<HTMLButtonElement>("button");
      const preferido = botoes?.[sentido === -1 ? 0 : 1];
      (preferido?.disabled ? botoes?.[sentido === -1 ? 1 : 0] : preferido)?.focus();
    });
  };

  return (
    <>
      <p className="enunciado">{e.enunciado}</p>

      {e.tipo === "caca-ao-erro" && (
        <div className="linhas-codigo" role="radiogroup" aria-label="Linhas do código">
          {e.codigo.split("\n").map((l, i) => (
            <label key={i} className={escolha === i + 1 ? "marcada" : undefined}>
              <input type="radio" name={e.id} checked={escolha === i + 1} onChange={() => escolher(i + 1)} />
              <i aria-hidden="true">{i + 1}</i>
              <code>{l}</code>
            </label>
          ))}
        </div>
      )}

      {(e.tipo === "preveja-o-resultado" || e.tipo === "complete") && (
        <>
          {e.codigo !== null && (
            <pre className="codigo-bloco">
              {e.tipo === "complete"
                ? e.codigo.split(/_{4,}/).flatMap((parte, i) =>
                    i ? [<mark key={i} aria-label={escolha === undefined ? "lacuna" : String(escolha)}>{escolha ?? "____"}</mark>, parte] : [parte],
                  )
                : e.codigo}
            </pre>
          )}
          <fieldset className="opcoes-exercicio">
            <legend className="sr-only">Respostas</legend>
            {e.opcoes.map((o) => (
              <label key={o} className={escolha === o ? "marcada" : undefined}>
                <input type="radio" name={e.id} checked={escolha === o} onChange={() => escolher(o)} />
                <code>{o}</code>
              </label>
            ))}
          </fieldset>
        </>
      )}

      {e.tipo === "ordene" && (
        <ol className="ordenar" ref={lista}>
          {ordem.map((item, i) => (
            <li key={item}>
              <span className="num" aria-hidden="true">
                {i + 1}
              </span>
              <span className="item">{item}</span>
              <button type="button" aria-label={`Subir: ${item}`} disabled={i === 0} onClick={() => levar(i, -1)}>
                <ArrowUp size={17} aria-hidden="true" />
              </button>
              <button type="button" aria-label={`Descer: ${item}`} disabled={i === ordem.length - 1} onClick={() => levar(i, 1)}>
                <ArrowDown size={17} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ol>
      )}
      <p className="sr-only" aria-live="polite">
        {anuncio}
      </p>

      <div className="exercicio-acoes">
        <button type="button" className="botao claro" disabled={e.tipo !== "ordene" && escolha === undefined} onClick={() => conferir(e.tipo === "ordene" ? ordem : escolha!)}>
          Conferir
        </button>
        {certo && onProximo && (
          <button type="button" className="botao" onClick={onProximo}>
            Próximo exercício
          </button>
        )}
      </div>
      <div role="status">
        {certo !== undefined && (
          <div className={`retorno ${certo ? "certo" : "errado"}`} ref={(el) => el?.scrollIntoView({ block: "nearest" })}>
            <img src={certo ? comemorando : pensativo} alt="" />
            <div>
              <b>
                {certo ? <Check size={17} aria-hidden="true" /> : <X size={17} aria-hidden="true" />} {certo ? "Certo" : "Ainda não"}
              </b>
              <p>{certo ? e.explicacao : `${e.dica} Tente de novo.`}</p>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
