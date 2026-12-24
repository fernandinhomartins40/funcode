import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Check, ChevronDown, Copy, Hand, Lightbulb, ListChecks, MessageSquareQuote } from "lucide-react";
import comemorando from "@/img/comemorando.webp";
import type { MissaoDaTrilha, MissaoNoProjeto } from "@/lib/ensino";
import type { AulaNaTela } from "@/lib/portal";
import { api } from "@/lib/socket";
import type { Prova } from "../../../src/ensino/tipos";

/** Como o passo fecha, dito para o aluno. Só `marcou` tem botão: o resto o Codey confere. */
function comoFecha(p: Prova): string {
  if (p.tipo === "abriu") return `Fecha quando você abrir ${{ projeto: "o projeto", painel: "o Painel", codigo: "o Código", historico: "o Histórico" }[p.onde]}.`;
  if (p.tipo === "arquivo-contem") return `Fecha sozinho quando o Codey achar no arquivo ${p.arquivo} o que o passo pede.`;
  if (p.tipo === "salvou-github") return "Fecha sozinho quando a versão chegar ao GitHub.";
  if (p.tipo === "portao-verde") return "Fecha sozinho quando os testes passarem.";
  if (p.tipo === "publicou") return "Fecha sozinho quando a página estiver no ar.";
  if (p.tipo === "valor-mudou") return "Fecha sozinho quando você mudar o valor.";
  return "Só você sabe se deu certo. Confira e marque.";
}

const CONFETE = Array.from({ length: 16 }, (_, i) => ({ "--x": `${(i * 37 + 9) % 97}%`, "--a": `${((i * 7) % 10) * 0.07}s`, "--g": `${(i * 47) % 180}deg`, "--c": ["var(--lima)", "#b29bff", "#f5f3fc", "var(--roxo)"][i % 4] }) as CSSProperties);

/**
 * A missão do projeto. Com guia: o passo de agora com o que fazer, o motivo, a dica e o pedido pronto. Sem guia: só a
 * lista, e as provas contam igual. Em tela estreita vira uma faixa no alto, que abre e fecha.
 */
export function GuiaDaMissao({
  m,
  guia,
  pasta,
  proxima,
  onUsarPedido,
  onMarcar,
  onProxima,
  onMissoes,
  onExercicios,
  aula,
}: {
  m: MissaoNoProjeto;
  guia: boolean;
  pasta: string;
  proxima?: MissaoDaTrilha;
  onUsarPedido: (texto: string) => void;
  onMarcar: (passo: number) => Promise<boolean>;
  onProxima: () => void;
  onMissoes: () => void;
  onExercicios: (ids: string[]) => void;
  aula?: AulaNaTela;
}) {
  const { missao, feitos, atual, terminou } = m;
  const total = missao.passos.length;
  const [vendo, setVendo] = useState(Math.max(0, atual));
  const [dica, setDica] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [aberto, setAberto] = useState(false); // tela estreita
  const [marcando, setMarcando] = useState<number>();
  const [festa, setFesta] = useState(false);
  const [aviso, setAviso] = useState("");
  const titulo = useRef<HTMLHeadingElement>(null);

  // Um passo fechou: a tela acompanha e conta qual foi. O que já estava feito ao abrir não é novidade.
  const antes = useRef(feitos);
  useEffect(() => {
    const novos = feitos.filter((i) => !antes.current.includes(i));
    antes.current = feitos;
    if (!novos.length) return;
    setAviso(`Passo ${novos.at(-1)! + 1} feito: ${missao.passos[novos.at(-1)!].titulo}`);
    if (terminou) setFesta(true), setAberto(true);
    const t = setTimeout(() => setAviso(""), 6000);
    return () => clearTimeout(t);
  }, [feitos, terminou, missao]);
  useEffect(() => {
    if (atual >= 0) setVendo(atual);
  }, [atual]);
  const raiz = useRef<HTMLElement>(null);
  useEffect(() => {
    setDica(false);
    raiz.current?.parentElement?.scrollTo({ top: 0 }); // o passo novo começa do alto
  }, [vendo, terminou]);

  const marcar = async (i: number) => {
    setMarcando(i);
    const teclado = document.activeElement?.matches(":focus-visible");
    if ((await onMarcar(i)) && teclado) requestAnimationFrame(() => titulo.current?.focus({ preventScroll: true })); // o botão some: o foco vai ao passo novo
    setMarcando(undefined);
  };
  const p = missao.passos[vendo];
  const feito = feitos.includes(vendo);
  const lista = (
    <ol className="passos-guia" aria-label="Passos da missão">
      {missao.passos.map((x, i) => {
        const sim = feitos.includes(i);
        const conteudo = (
          <>
            <span className={`num${sim ? " feito" : ""}`} aria-hidden="true">
              {sim ? <Check size={13} strokeWidth={3} /> : i + 1}
            </span>
            <span className="flex-1">
              {x.titulo}
              {sim && <span className="sr-only"> (feito)</span>}
            </span>
          </>
        );
        return (
          <li key={i}>
            {guia && !terminou ? (
              <button type="button" aria-current={i === vendo ? "step" : undefined} onClick={() => setVendo(i)}>
                {conteudo}
              </button>
            ) : (
              <div className={`passo-lista${sim ? " feito" : ""}`}>
                {conteudo}
                {!sim && x.prova.tipo === "marcou" && (
                  <button type="button" className="botao" disabled={marcando !== undefined} aria-label={`Já fiz: ${x.titulo}`} onClick={() => void marcar(i)}>
                    Já fiz
                  </button>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );

  return (
    <section ref={raiz} className="guia guia-missao" data-aberto={aberto} aria-label={`Missão: ${missao.titulo}`}>
      <button type="button" className="guia-faixa" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        <span className="num" aria-hidden="true">
          {terminou ? <Check size={13} strokeWidth={3} /> : `${feitos.length}/${total}`}
        </span>
        <span className="min-w-0 flex-1 truncate">{terminou ? "Missão completa" : guia ? `Passo ${atual + 1}: ${missao.passos[atual].titulo}` : missao.titulo}</span>
        <ChevronDown size={17} aria-hidden="true" />
      </button>
      <div className="guia-corpo">
        <header>
          <p className="guia-topo">Semana {m.semana}</p>
          <p className="guia-missao-nome">{missao.titulo}</p>
          <div className="guia-barra" role="img" aria-label={`${feitos.length} de ${total} passos feitos`}>
            {missao.passos.map((_, i) => (
              <i key={i} className={feitos.includes(i) ? "feito" : guia && i === atual ? "atual" : undefined} />
            ))}
          </div>
        </header>
        {aula?.missao?.id === missao.id && (!terminou || aula.missao.ajuda?.situacao === "aberta") && <AjudaDaAula aula={aula} passo={terminou ? total : atual + 1} />}
        <p className="guia-aviso" role="status">
          {aviso && !terminou && (
            <>
              <Check size={15} aria-hidden="true" /> {aviso}
            </>
          )}
        </p>

        {terminou ? (
          <div className="fim-missao">
            {festa && (
              <span className="confete" aria-hidden="true">
                {CONFETE.map((s, i) => (
                  <i key={i} style={s} />
                ))}
              </span>
            )}
            <img src={comemorando} alt="" />
            <h2 ref={titulo} tabIndex={-1}>
              Missão completa
            </h2>
            {missao.exercicios.length > 0 && (
              <>
                <p>{missao.exercicios.length === 1 ? "Há 1 exercício" : `Há ${missao.exercicios.length} exercícios`} sobre o que você acabou de fazer.</p>
                <button type="button" className="botao claro" onClick={() => onExercicios(missao.exercicios)}>
                  <ListChecks size={16} aria-hidden="true" /> {missao.exercicios.length === 1 ? "Fazer o exercício" : "Fazer os exercícios"}
                </button>
              </>
            )}
            {proxima ? (
              <>
                <p>A próxima da trilha é {proxima.titulo}.</p>
                <button type="button" className={missao.exercicios.length ? "botao" : "botao claro"} onClick={onProxima}>
                  Próxima missão
                </button>
              </>
            ) : (
              <p>Você fez todas as missões que já chegaram. Continue mexendo neste projeto quando quiser.</p>
            )}
            <button type="button" className="ligacao" onClick={onMissoes}>
              Ver a trilha
            </button>
          </div>
        ) : guia ? (
          <>
            <div className="passo-agora">
              <p className="guia-conta">
                Passo {vendo + 1} de {total}
                {feito ? <b className="feito">Feito</b> : vendo !== atual && <b>Depois</b>}
              </p>
              <h2 ref={titulo} tabIndex={-1}>
                {p.titulo}
              </h2>
              <p>{p.fazer}</p>
              <p className="porque">
                <b>Por quê:</b> {p.porque}
              </p>
              {p.pedidoPronto && (
                <div className="pedido-pronto">
                  <p>{p.pedidoPronto}</p>
                  <button type="button" className="botao" onClick={() => (onUsarPedido(p.pedidoPronto!), setAberto(false))}>
                    <MessageSquareQuote size={15} aria-hidden="true" /> Levar para a conversa
                  </button>
                </div>
              )}
              <button type="button" className="ligacao" aria-expanded={dica} onClick={() => setDica(!dica)}>
                <Lightbulb size={15} aria-hidden="true" /> {dica ? "Esconder a dica" : "Ver uma dica"}
              </button>
              {dica && <p className="dica-passo">{p.dica}</p>}
              {!feito && (
                <div className="como-fecha">
                  <p>{comoFecha(p.prova)}</p>
                  {p.prova.tipo === "marcou" && (
                    <button type="button" className="botao claro" disabled={marcando !== undefined} onClick={() => void marcar(vendo)}>
                      <Check size={16} aria-hidden="true" /> Já fiz
                    </button>
                  )}
                </div>
              )}
            </div>
            {lista}
          </>
        ) : (
          <>
            {lista}
            <p className="guia-nota">
              Sem guia: faça do seu jeito e em qualquer ordem. Os passos fecham do mesmo modo.
            </p>
          </>
        )}

        <div className="guia-pasta">
          <span className="sr-only">Pasta do projeto: </span>
          <code title={pasta}>{pasta}</code>
          <button type="button" className="redondo menor" aria-label={copiado ? "Caminho copiado" : "Copiar o caminho da pasta do projeto"} title="Copiar o caminho da pasta" onClick={() => void navigator.clipboard.writeText(pasta).then(() => (setCopiado(true), setTimeout(() => setCopiado(false), 2500)))}>
            {copiado ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </section>
  );
}

/** Só durante a missão da aula. Vão a missão e o passo, e mais nada; o que o professor fez volta para cá. */
function AjudaDaAula({ aula, passo }: { aula: AulaNaTela; passo: number }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const ajuda = aula.missao!.ajuda;
  const mandar = async (pedir: boolean) => {
    setEnviando(true);
    setErro("");
    const r = await api("POST", "/portal/ajuda", { pedir, passo });
    setEnviando(false);
    if (!r.ok) setErro(r.erro);
  };
  const aberta = ajuda?.situacao === "aberta";
  const atendida = ajuda?.situacao === "atendida" && ajuda.passo === passo && !aula.semInternet;
  return (
    <section className={`ajuda-aula${aberta ? " aberta" : ""}`} aria-label="Ajuda do professor">
      <p role="status">
        {aberta ? (
          <>
            <b>Ajuda pedida no passo {ajuda.passo}</b>
            {aula.semInternet ? "Sem internet: não dá para saber se o professor já viu." : "O pedido chegou ao professor."}
          </>
        ) : atendida ? (
          <>
            <b>
              <Check size={15} aria-hidden="true" /> Pedido atendido
            </b>
            O professor marcou o seu pedido como atendido.
          </>
        ) : (
          <>
            <b>Missão da aula</b>
            {aula.semInternet ? "Sem internet: para pedir ajuda agora, levante a mão." : "Travou? O professor vê só o passo."}
          </>
        )}
      </p>
      <button type="button" className="botao" disabled={enviando} onClick={() => void mandar(!aberta)}>
        {!aberta && <Hand size={16} aria-hidden="true" />}
        {enviando ? "Enviando" : aberta ? "Cancelar pedido" : atendida ? "Pedir de novo" : "Pedir ajuda"}
      </button>
      {erro && (
        <p className="ajuda-erro" role="alert">
          {erro}
        </p>
      )}
    </section>
  );
}

/** Projeto livre, com o guia ligado. */
export const SemMissao = ({ onMissoes }: { onMissoes: () => void }) => (
  <section className="guia-desligado" aria-label="Guia">
    <h2>Este projeto não tem missão</h2>
    <p>Peça o que quiser na conversa. Se preferir seguir passos, escolha uma missão da trilha.</p>
    <button type="button" className="botao" onClick={onMissoes}>
      <ListChecks size={16} aria-hidden="true" /> Ver as missões
    </button>
  </section>
);
