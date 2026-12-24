import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as Ponteiro } from "react";
import { ArrowDown, ArrowUp, Check, GripVertical, Lock, X } from "lucide-react";
import comemorando from "@/img/comemorando.webp";
import pensativo from "@/img/pensativo.webp";
import apontando from "@/img/apontando.webp";
import { api, mostrarErro, ouvirExercicios } from "@/lib/socket";
import { Esfera } from "./Esfera";
import { levar } from "../../../src/ensino/ordem";
import type { EstadoExercicios, ExercicioPublico, Resposta, Retorno } from "../../../src/ensino/tipos";

const NOME: Record<ExercicioPublico["tipo"], string> = { "caca-ao-erro": "Caça ao erro", "preveja-o-resultado": "Preveja o resultado", complete: "Complete", ordene: "Ordene" };
const COMO: Record<ExercicioPublico["tipo"], string> = {
  "caca-ao-erro": "Marque a linha que causa o problema.",
  "preveja-o-resultado": "Pense no que vai acontecer antes de escolher.",
  complete: "Escolha o que entra na lacuna.",
  ordene: "Arraste pela alça, ou use as setas.",
};
type Semana = EstadoExercicios["semanas"][number];

/** O que o servidor local tem. O acerto é conferido e guardado lá; o do portal chega por aqui também. */
function useExercicios() {
  const [semanas, setSemanas] = useState<Semana[]>();
  const receber = useCallback((r: Awaited<ReturnType<typeof api<EstadoExercicios>>>) => {
    if (r.ok) setSemanas(r.dados.semanas);
  }, []);
  const ler = useCallback(() => api<EstadoExercicios>("GET", "/exercicios").then(receber), [receber]);
  useEffect(() => {
    // Primeiro o que já está no PC (vale sem internet); depois o portal, se houver conta.
    const atualizar = () => void api<EstadoExercicios>("POST", "/exercicios/atualizar").then(receber);
    void ler().then(atualizar);
    const parar = ouvirExercicios(() => void ler());
    window.addEventListener("focus", atualizar);
    return () => {
      parar();
      window.removeEventListener("focus", atualizar);
    };
  }, [ler, receber]);
  return { semanas, ler };
}

const primeiroAberto = (s?: Semana) => (s?.exercicios.find((e) => !e.resolvido) ?? s?.exercicios[0])?.id;

/** Os exercícios das semanas, na ordem da trilha. `daMissao`: os da missão que o aluno acabou de terminar. */
export function Exercicios({ guia, daMissao }: { guia: boolean; daMissao?: string[] }) {
  const { semanas, ler } = useExercicios();
  const [escolhido, setEscolhido] = useState<string>();
  const titulo = useRef<HTMLHeadingElement>(null);
  const todos = semanas?.flatMap((s) => s.exercicios) ?? [];
  const inicial = daMissao?.map((id) => todos.find((e) => e.id === id)).find((e) => e && !e.resolvido)?.id ?? daMissao?.find((id) => todos.some((e) => e.id === id)) ?? primeiroAberto(semanas?.find((s) => s.exercicios.some((e) => !e.resolvido)) ?? semanas?.find((s) => s.exercicios.length));
  const atualId = escolhido ?? inicial;
  // Fixa o primeiro escolhido: acertar não pode trocar de exercício sozinho.
  useEffect(() => {
    if (!escolhido && inicial) setEscolhido(inicial);
  }, [escolhido, inicial]);

  if (!semanas) return <main className="flex flex-1 items-center justify-center text-[13px] text-fg-3">Carregando os exercícios.</main>;
  const semana = semanas.find((s) => s.exercicios.some((e) => e.id === atualId));
  const e = semana?.exercicios.find((x) => x.id === atualId);
  if (!semana || !e) return <main className="flex flex-1 items-center justify-center text-[13px] text-fg-3">Os exercícios ainda não estão disponíveis neste Codey.</main>;

  const i = semana.exercicios.indexOf(e);
  const certos = semana.exercicios.flatMap((x, n) => (x.resolvido ? [n] : []));
  const abertas = semanas.filter((s) => s.exercicios.length);
  const fechadas = semanas.filter((s) => !s.exercicios.length);
  const proximo = semana.exercicios[i + 1] ?? abertas[abertas.indexOf(semana) + 1]?.exercicios[0];
  const ir = (id: string) => {
    setEscolhido(id);
    requestAnimationFrame(() => titulo.current?.focus({ preventScroll: true }));
  };
  return (
    <main className="exercicios">
      <nav className="exercicios-lista" aria-label="Exercícios">
        <Esfera anel={{ total: semana.exercicios.length, atual: i, feitos: certos }} rotulo={`Codey. ${certos.length} de ${semana.exercicios.length} exercícios certos na semana ${semana.numero}`} />
        <p className="guia-conta" role="status">
          {certos.length} de {semana.exercicios.length} certos
        </p>
        <ul className="semanas-ex">
          {abertas.map((s) => (
            <li key={s.numero}>
              <button type="button" className="semana-ex" aria-expanded={s === semana} onClick={() => s !== semana && ir(primeiroAberto(s)!)}>
                <span>
                  <small>Semana {s.numero}</small>
                  {s.titulo}
                </span>
                <b>
                  {s.exercicios.filter((x) => x.resolvido).length}/{s.exercicios.length}
                </b>
              </button>
              {s === semana && (
                <ol className="passos-guia">
                  {s.exercicios.map((x, n) => (
                    <li key={x.id}>
                      <button type="button" aria-current={x.id === e.id ? "step" : undefined} onClick={() => ir(x.id)}>
                        <span className={`num${x.resolvido ? " feito" : ""}`} aria-hidden="true">
                          {x.resolvido ? <Check size={13} /> : n + 1}
                        </span>
                        <span className="nome">
                          <span className="sr-only">Exercício {n + 1}: </span>
                          {NOME[x.tipo]}
                          {daMissao?.includes(x.id) && <em>da missão</em>}
                          {x.resolvido && <span className="sr-only"> (certo)</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </li>
          ))}
        </ul>
        {fechadas.length > 0 && (
          <details className="semanas-fechadas">
            <summary>
              <Lock size={14} aria-hidden="true" /> {fechadas.length === 1 ? "1 semana" : `${fechadas.length} semanas`} ainda sem exercícios
            </summary>
            <ul>
              {fechadas.map((s) => (
                <li key={s.numero}>
                  <b>Semana {s.numero}</b> {s.titulo}
                  <span className="sr-only">: ainda não disponível</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        {guia && <p className="guia-nota">Cada acerto acende um arco da esfera.</p>}
      </nav>

      <section className="exercicio" aria-labelledby="exercicio-titulo">
        <div className="exercicio-dentro">
          <p className="guia-topo">
            Semana {semana.numero}, exercício {i + 1} de {semana.exercicios.length}
            {daMissao?.includes(e.id) && <span className="selo-missao">Da missão</span>}
          </p>
          <h1 id="exercicio-titulo" ref={titulo} tabIndex={-1}>
            {NOME[e.tipo]}
          </h1>
          <Um key={`${e.id}@${e.versao}`} e={e} guia={guia} recarregar={ler} onProximo={proximo ? () => ir(proximo.id) : undefined} />
          {guia && <p className="guia-nota">Funciona sem internet. Com o portal conectado, o que você acerta aqui aparece lá, e o contrário também.</p>}
        </div>
        <img className="mascote" src={apontando} alt="" />
      </section>
    </main>
  );
}

function Um({ e, guia, recarregar, onProximo }: { e: ExercicioPublico; guia: boolean; recarregar: () => Promise<void>; onProximo?: () => void }) {
  const [marcado, setMarcado] = useState<number | string>();
  const [montado, setMontado] = useState(e.opcoes);
  const [dica, setDica] = useState<string>();
  const [indo, setIndo] = useState(false);
  const certo = !!e.resolvido;
  const salvo = e.resolvido?.resposta;
  const escolha = certo ? (salvo as number | string) : marcado;
  const ordem = Array.isArray(salvo) ? salvo : montado;

  const escolher = (x: number | string) => {
    setMarcado(x);
    setDica(undefined);
  };
  const conferir = async () => {
    const resposta: Resposta = e.tipo === "ordene" ? montado : marcado!;
    setDica(undefined);
    setIndo(true);
    const r = await api<Retorno>("POST", "/exercicios/responder", { id: e.id, versao: e.versao, resposta });
    if (!r.ok) mostrarErro(r.erro);
    else if (r.dados.acertou) await recarregar();
    else setDica(r.dados.dica);
    setIndo(false);
  };

  return (
    <>
      <p className="enunciado">{e.enunciado}</p>
      {guia && !certo && <p className="guia-nota como">{COMO[e.tipo]}</p>}

      {e.tipo === "caca-ao-erro" && (
        <div className="linhas-codigo" role="radiogroup" aria-label="Linhas do código">
          {e.codigo!.split("\n").map((l, i) => (
            <label key={i} className={escolha === i + 1 ? (certo ? "marcada certa" : "marcada") : undefined}>
              <input type="radio" name={e.id} aria-label={`Linha ${i + 1}: ${l.trim() || "vazia"}`} checked={escolha === i + 1} disabled={certo || !l.trim()} onChange={() => escolher(i + 1)} />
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
          <fieldset className="opcoes-exercicio" disabled={certo}>
            <legend className="sr-only">Respostas</legend>
            {e.opcoes.map((o) => (
              <label key={o} className={escolha === o ? (certo ? "marcada certa" : "marcada") : undefined}>
                <input type="radio" name={e.id} checked={escolha === o} onChange={() => escolher(o)} />
                <code>{o}</code>
              </label>
            ))}
          </fieldset>
        </>
      )}

      {e.tipo === "ordene" && <Ordenar ordem={ordem} travado={certo} onOrdem={(nova) => (setMontado(nova), setDica(undefined))} />}

      <div className="exercicio-acoes">
        {!certo && (
          <button type="button" className="botao claro" disabled={indo || (e.tipo !== "ordene" && marcado === undefined)} onClick={() => void conferir()}>
            Conferir
          </button>
        )}
        {certo && onProximo && (
          <button type="button" className="botao claro" onClick={onProximo}>
            Próximo exercício
          </button>
        )}
      </div>
      <div role="status">
        {(certo || dica) && (
          <div className={`retorno ${certo ? "certo" : "errado"}`} ref={(el) => el?.scrollIntoView({ block: "nearest" })}>
            <img src={certo ? comemorando : pensativo} alt="" />
            <div>
              <b>
                {certo ? <Check size={17} aria-hidden="true" /> : <X size={17} aria-hidden="true" />} {certo ? "Certo" : "Ainda não"}
              </b>
              <p>{certo ? e.resolvido!.explicacao : `${dica} Tente de novo.`}</p>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

/** Ordenar arrastando pela alça (mouse ou dedo), com as setas do teclado na alça, ou com os botões de subir e descer. */
function Ordenar({ ordem, travado, onOrdem }: { ordem: string[]; travado: boolean; onOrdem: (nova: string[]) => void }) {
  const [anuncio, setAnuncio] = useState("");
  const [arrastando, setArrastando] = useState<string>();
  const lista = useRef<HTMLOListElement>(null);
  const largar = useRef<() => void>(undefined);
  useEffect(() => () => largar.current?.(), []);
  const contar = (item: string, nova: string[]) => setAnuncio(`${item}: posição ${nova.indexOf(item) + 1} de ${nova.length}`);

  const mover = (i: number, sentido: -1 | 1, alvo: "pega" | "subir" | "descer") => {
    const nova = levar(ordem, i, i + sentido);
    if (nova === ordem) return;
    onOrdem(nova);
    contar(ordem[i], nova);
    // O foco segue o item; na ponta, o botão daquele sentido sai do teclado e o outro recebe o foco.
    requestAnimationFrame(() => {
      const li = lista.current?.children[i + sentido];
      const botao = li?.querySelector<HTMLButtonElement>(`[data-botao="${alvo}"]`);
      (botao?.disabled ? li?.querySelector<HTMLButtonElement>(`[data-botao="${alvo === "subir" ? "descer" : "subir"}"]`) : botao)?.focus();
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
      const outros = [...(lista.current?.children ?? [])] as HTMLElement[];
      const para = outros.filter((li) => li.dataset.item !== item && li.getBoundingClientRect().top + li.offsetHeight / 2 < m.clientY).length;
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

  return (
    <>
      <ol className={`ordenar${travado ? " certa" : ""}`} ref={lista}>
        {ordem.map((item, i) => (
          <li key={item} data-item={item} className={arrastando === item ? "arrastando" : undefined}>
            {!travado && (
              <button type="button" className="pega" data-botao="pega" aria-label={`Mover: ${item}. Posição ${i + 1} de ${ordem.length}. Use as setas para cima e para baixo.`} onPointerDown={pegar(item)} onKeyDown={teclas(i)}>
                <GripVertical size={18} aria-hidden="true" />
              </button>
            )}
            <span className="num" aria-hidden="true">
              {i + 1}
            </span>
            <span className="item">{item}</span>
            {!travado && (
              <>
                <button type="button" data-botao="subir" aria-label={`Subir: ${item}`} disabled={i === 0} onClick={() => mover(i, -1, "subir")}>
                  <ArrowUp size={17} aria-hidden="true" />
                </button>
                <button type="button" data-botao="descer" aria-label={`Descer: ${item}`} disabled={i === ordem.length - 1} onClick={() => mover(i, 1, "descer")}>
                  <ArrowDown size={17} aria-hidden="true" />
                </button>
              </>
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
