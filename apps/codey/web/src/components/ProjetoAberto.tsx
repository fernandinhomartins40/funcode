import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { AgenteResumo, PerfilResumo, ProjetoResumo, Provedor, Status } from "../../../src/tipos";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ArrowDown, ArrowLeft, ArrowUp, ChevronDown, Ellipsis, Globe, MessagesSquare, Square, Workflow } from "lucide-react";
import { Conversa } from "./Conversa";
import { PaginaPlano } from "./PaginaPlano";
import { AvisoLimite } from "./AvisoLimite";
import { CONFIRMA, FormAgente, FormMidia } from "./FormulariosProjeto";
import { Gaveta, PontoIa } from "./Gaveta";
import { GavetaIa } from "./GavetaIa";
import { EditarProjeto, Memoria } from "./GavetaProjeto";
import { Publicar } from "./Publicar";
import { PedidoPermissao } from "./PedidoPermissao";
import { Abas } from "./Abas";
import { CicloPedido } from "./CicloPedido";
import { VISTAS, VistaDoProjeto, type Vista } from "./VistaDoProjeto";
import { GuiaDaMissao, SemMissao } from "./GuiaDaMissao";
import { anelDaMissao, faseDoCiclo } from "../../../src/ensino/anel";
import { pedeProximoPasso } from "../../../src/jarvis/proximo-passo";
import { abriuNoProjeto, type Missoes } from "@/lib/ensino";
import type { AulaNaTela } from "@/lib/portal";
import { usePlano } from "@/lib/plano";
import { grupoAtual, grupos } from "@/lib/fluxograma";
import { useResposta, type Assistente } from "@/lib/assistente";
import { criarNucleo, type EstadoNucleo } from "@/lib/nucleo";
import { estreita0, lugaresDoProjeto } from "@/lib/orbita";
import { nivelMicrofone, nivelVoz } from "@/lib/nivel";
import { api, mostrarErro, post, responder, useLinha, useParciais } from "@/lib/socket";
import { agenteOcupado, naMesmaPasta, NOME_PROVEDOR, ocupado, primeiroPedido, PROVEDORES, rotaAgente } from "@/lib/projetos";

/** @claude, @codex, @antigravity ou @codey em qualquer ponto; no começo, a menção sai do texto. */
const MENCAO = /(^|\s)@(claude|codex|antigravity|codey)\b/i;
const MENCAO_PARCIAL = /(^|\s)@(\w*)$/;

export const NOME_STATUS: Record<Status, string> = {
  parado: "Parado",
  trabalhando: "Trabalhando",
  aguardando_permissao: "Esperando você",
  pronto: "Pronto",
  pausado_limite: "Limite atingido",
  em_espera: "Na fila",
  erro: "Com erro",
};
const junta = (n: string[]) => (n.length < 2 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} e ${n.at(-1)}`);
/** Linha pequena da IA em órbita. */
const fazendo = (a: AgenteResumo) => (a.status === "trabalhando" && a.atividade ? a.atividade : NOME_STATUS[a.status]);

/** Mensagem para outra IA continuar ou revisar. O outro agente não vê a conversa deste: vai o resumo e onde está o trabalho. */
function textoPassagem(de: AgenteResumo) {
  const onde = de.isolado ? `\n\nO trabalho está na cópia isolada ${de.pasta}.` : "";
  return `O ${NOME_PROVEDOR[de.provedor]} trabalhou neste projeto. Último resumo dele:\n\n${de.ultimoResumo}${onde}\n\nContinue esse trabalho ou revise o que foi feito.`;
}

type Aberta = { ia: Provedor } | "adicionar" | "midia" | "memoria" | "editar" | "remover" | "publicar" | null;

export function ProjetoAberto({
  projeto: p,
  projetos,
  agente: a,
  perfis,
  assistente,
  gravando,
  faixaVoz,
  pendencia,
  botaoMic,
  onAba,
  onAbrir,
  onRemovido,
  onEntrar,
  onContas,
  onVoltar,
  focarPedido,
  onFocado,
  missoes,
  aula,
  onProxima,
  onMissoes,
  onExercicios,
}: {
  projeto: ProjetoResumo;
  projetos: ProjetoResumo[]; // para trocar de projeto pelo nome
  agente: AgenteResumo; // a IA que os atalhos do teclado alcançam
  perfis: PerfilResumo[];
  assistente: Assistente;
  gravando: boolean; // ditado do campo em andamento
  faixaVoz?: ReactNode; // RF-18: estado do ditado
  pendencia?: ReactNode; // o que falta para a voz, com os botões de sempre
  botaoMic: ReactNode; // RF-18: microfone do campo
  onAba: (provedor: Provedor) => void;
  onAbrir: (id: string) => void;
  onRemovido: () => void;
  onEntrar: (perfilId: string) => void; // conta sem login leva ao login
  onContas: () => void;
  onVoltar: () => void; // todos os projetos
  focarPedido?: boolean; // veio das boas-vindas
  onFocado?: () => void;
  missoes: Pick<Missoes, "guia" | "doProjeto" | "marcar" | "proxima" | "marco">;
  aula?: AulaNaTela; // a missão que o professor abriu para a turma
  onProxima: (missao: string) => void;
  onMissoes: () => void;
  onExercicios: (ids: string[]) => void;
}) {
  const [vista, setVista] = useState<Vista>("conversa");
  const [gaveta, setGaveta] = useState<Aberta>(null);
  const [vezDePublicar, setVezDePublicar] = useState(0); // cada abertura começa lendo de novo
  const [noPlano, setNoPlano] = useState<"aberto" | "saindo" | null>(null);
  const [logCompleto, setLogCompleto] = useState(false);
  // Rascunho por projeto: voltar à lista desmonta a tela e o texto não pode se perder.
  const chaveRascunho = `rascunho:${p.id}`;
  const [texto, setTexto] = useState(() => sessionStorage.getItem(chaveRascunho) ?? "");
  const { plano, recarregar } = usePlano(p.id);
  const linha = useLinha(p.id);
  const parciais = useParciais(p.id);
  const conversaRef = useRef<HTMLDivElement>(null);
  const campoRef = useRef<HTMLTextAreaElement>(null);
  // Veio das boas-vindas: o foco cai no campo, pronto para o primeiro pedido.
  useEffect(() => {
    if (!focarPedido) return;
    campoRef.current?.focus();
    onFocado?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focarPedido]);
  const { guia } = missoes;
  const m = missoes.doProjeto(p.id);
  const { ultima, recente } = useResposta(assistente, missoes.marco);
  const proxima = m && (missoes.proxima(m.missao.id) ?? missoes.proxima());
  // Provas de "abrir": conta ao motor o que está na tela. Ele só fecha o passo que pede isso.
  const missaoAberta = m && !m.terminou ? m.missao.id : undefined;
  useEffect(() => {
    if (!missaoAberta) return;
    abriuNoProjeto(p.id, "projeto");
    if (vista === "painel" || vista === "codigo" || vista === "historico") abriuNoProjeto(p.id, vista);
  }, [p.id, missaoAberta, vista]);
  /** O pedido pronto vai para o campo, sem enviar e sem apagar o que ele escrevia; o primeiro [trecho a trocar] já fica marcado. */
  function usarPedido(pedido: string) {
    const novo = !texto.trim() || texto.includes(pedido) ? pedido : `${texto.trimEnd()}\n\n${pedido}`;
    setVista("conversa");
    setNoPlano(null);
    setTexto(novo);
    requestAnimationFrame(() => {
      const c = campoRef.current;
      if (!c) return;
      const inicio = novo.indexOf("[", novo.length - pedido.length);
      c.focus();
      if (inicio >= 0) c.setSelectionRange(inicio, novo.indexOf("]", inicio) + 1);
      c.scrollTop = 0;
    });
  }
  const varios = p.agentes.length > 1;
  const trabalhando = p.agentes.filter((x) => x.status === "trabalhando");
  const juntos = naMesmaPasta(p);
  const semLogin = (x: AgenteResumo) => perfis.find((c) => c.id === x.perfil)?.logado === false;
  const pedidos = p.agentes.flatMap((x) => x.permissoes.map((pedido) => ({ x, pedido })));
  const primeiro = primeiroPedido(p, a.provedor)?.pedido.id;
  const pedido = pedidos.find((q) => q.pedido.id === primeiro) ?? pedidos[0];
  // Fora da conversa, a esfera fica pequena, no canto, e a vista ocupa o espaço que abriu.
  const ferramenta = vista !== "conversa";
  const conversando = vista !== "conversa" || linha.length > 0 || p.agentes.some((x) => ["erro", "pausado_limite", "em_espera"].includes(x.status));
  const naGaveta = gaveta && typeof gaveta === "object" ? p.agentes.find((x) => x.provedor === gaveta.ia) : undefined;

  // ---------- Núcleo e IAs em órbita ----------
  const palco = useRef<HTMLElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const orbitas = useRef<(HTMLButtonElement | null)[]>([]);
  const nucleo = useRef<ReturnType<typeof criarNucleo> | null>(null);
  const rodape = useRef<HTMLDivElement>(null);
  const caixaLegenda = useRef<HTMLDivElement>(null);
  const cabecalho = useRef<HTMLDivElement>(null);
  const [tamanho, setTamanho] = useState({ w: 0, h: 0, leg: 0, pe: 0, cab: 60 });
  const medir = () => {
    if (!palco.current) return;
    const m = { w: palco.current.clientWidth, h: palco.current.clientHeight, leg: caixaLegenda.current?.offsetHeight ?? 0, pe: rodape.current?.offsetHeight ?? 0, cab: cabecalho.current?.offsetHeight || 60 };
    setTamanho((t) => (t.w === m.w && t.h === m.h && t.leg === m.leg && t.pe === m.pe && t.cab === m.cab ? t : m));
  };
  useLayoutEffect(medir); // a legenda entra, sai e muda de tamanho com o que a tela mostra
  useEffect(() => {
    nucleo.current = criarNucleo(
      tela.current!,
      (s, t) => (s === "ouvindo" ? nivelMicrofone() || 0.2 + 0.12 * Math.sin(t * 6) : (nivelVoz() ?? 0.12 + 0.06 * Math.sin(t * 5))),
      (l) =>
        l.pontos.forEach((pt, i) => {
          const el = orbitas.current[i];
          if (el) (el.style.left = `${pt.x}px`), (el.style.top = `${pt.y}px`), (el.style.visibility = "visible");
        }),
    );
    const ro = new ResizeObserver(medir);
    ro.observe(palco.current!);
    if (rodape.current) ro.observe(rodape.current);
    if (cabecalho.current) ro.observe(cabecalho.current);
    return () => {
      ro.disconnect();
      nucleo.current?.parar();
    };
  }, []);
  const fase = assistente.fase;
  const estado: EstadoNucleo = gravando ? "ouvindo" : fase === "ouvindo" || fase === "pensando" || fase === "falando" ? fase : "espera";
  const lugar = lugaresDoProjeto(tamanho.w, tamanho.h, p.agentes.length, conversando, tamanho.leg, tamanho.pe, ferramenta, tamanho.cab);
  // O anel da missão passa por fora da esfera: ela encolhe um pouco para ele não encostar nas IAs nem no topo.
  const raio = m ? lugar.r * (estreita0(tamanho.w) && conversando && !ferramenta ? 0.76 : 0.86) : lugar.r;
  const semLugar = tamanho.pe > 0 && lugar.legenda + tamanho.leg > tamanho.h - tamanho.pe; // o campo cresceu com um pedido longo
  // Cartões das IAs que o dono arrastou: fração da área, por projeto e por largura (computador ou celular).
  const chaveSoltos = `orbita-projeto:${p.id}:${estreita0(tamanho.w) ? "cel" : "pc"}:${conversando ? "c" : "v"}`;
  const [soltos, setSoltos] = useState<Record<string, { x: number; y: number }>>({});
  useEffect(() => {
    try {
      setSoltos(JSON.parse(localStorage.getItem(chaveSoltos) ?? "{}") ?? {});
    } catch {
      setSoltos({});
    }
  }, [chaveSoltos]);
  const arrasto = useRef<{ ia: string; dx: number; dy: number; x0: number; y0: number; moveu: boolean } | null>(null);
  const [arrastando, setArrastando] = useState<string>();
  p.agentes.forEach((x, i) => {
    const s = soltos[x.provedor];
    if (s && lugar.pontos[i]) lugar.pontos[i] = { x: s.x * tamanho.w, y: s.y * tamanho.h };
  });
  function mover(el: HTMLElement, ia: string, x: number, y: number) {
    const mx = el.offsetWidth / 2 + 6;
    const my = el.offsetHeight / 2 + 6;
    const topo = (document.querySelector<HTMLElement>(".cabeca-projeto")?.offsetHeight ?? 0) + my; // abaixo do nome e dos botões
    const novo = { ...soltos, [ia]: { x: Math.min(tamanho.w - mx, Math.max(mx, x)) / tamanho.w, y: Math.min(tamanho.h - my, Math.max(topo, y)) / tamanho.h } };
    setSoltos(novo);
    return novo;
  }
  // A cor da esfera é a da IA que fez algo por último entre as que estão trabalhando.
  const ultimaAtiva = [...linha].reverse().find((e) => trabalhando.some((a) => a.provedor === e.agente))?.agente ?? trabalhando[0]?.provedor;
  const estreita = estreita0(tamanho.w);
  useLayoutEffect(() => {
    nucleo.current?.atualizar({
      estado,
      cx: lugar.cx,
      cy: lugar.cy,
      r: raio,
      suave: !arrastando,
      tom: ultimaAtiva,
      linhas: p.agentes.map((x, i) => ({ ...lugar.pontos[i], ias: [x.provedor], ativas: agenteOcupado(x) ? [x.provedor] : [] })),
      anel: anelDaMissao(guia, m),
    });
  });

  // Tarefa saindo do Codey (ou sua) para a IA, e o resultado voltando: um pulso na linha dela.
  const vistoN = useRef<number | null>(null);
  useEffect(() => {
    const ultimo = linha.at(-1)?.n ?? 0;
    if (vistoN.current === null) return void (vistoN.current = ultimo); // o que já estava ao abrir não pulsa
    for (const e of linha.filter((x) => x.n > vistoN.current!)) {
      const k = p.agentes.findIndex((a) => a.provedor === e.agente);
      if (k < 0) continue;
      if (e.tipo === "voce") nucleo.current?.pulsar(k, e.agente, true);
      else if (e.tipo === "claude" && e.autor !== "coordenador") nucleo.current?.pulsar(k, e.agente, false);
    }
    vistoN.current = Math.max(vistoN.current, ultimo);
  }, [linha]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Conversa ----------
  useEffect(() => {
    if (texto) sessionStorage.setItem(chaveRascunho, texto);
    else sessionStorage.removeItem(chaveRascunho);
  }, [texto, chaveRascunho]);
  // Acompanha o fim enquanto o dono está no fim; subiu para ler, a conversa não o arranca dali.
  const [noFim, setNoFim] = useState(true);
  const dentroRef = useRef<HTMLDivElement>(null);
  const seguir = useRef(true);
  const ultimoTopo = useRef(0);
  const irAoFim = (suave = false) => conversaRef.current?.scrollTo({ top: conversaRef.current.scrollHeight, behavior: suave ? "smooth" : "auto" });
  useEffect(() => {
    const ro = new ResizeObserver(() => seguir.current && irAoFim());
    ro.observe(dentroRef.current!);
    ro.observe(conversaRef.current!);
    return () => ro.disconnect();
  }, []);
  // Escondida, a conversa perde a altura: ao voltar para ela, vai ao fim antes que isso pareça o aluno subindo para ler.
  useLayoutEffect(() => {
    if (vista === "conversa" && seguir.current) irAoFim();
  }, [vista]);

  const parcial = texto.match(MENCAO_PARCIAL);
  const sugestoes = parcial ? [...p.agentes.map((x) => x.provedor as string), "codey"].filter((x) => x.startsWith(parcial[2].toLowerCase())) : [];
  const completar = (nome: string) => {
    setTexto(texto.replace(MENCAO_PARCIAL, `$1@${nome} `));
    campoRef.current?.focus();
  };

  async function enviar() {
    const t = texto.trim();
    if (!t) return;
    // "Próximo passo" com missão aberta: o app já sabe a resposta, sem gastar IA.
    if (missaoAberta && pedeProximoPasso(t)) {
      assistente.enviarTexto(t);
      return setTexto("");
    }
    // Sem menção vai ao coordenador (sem Claude nem Codex no projeto, à IA principal); com @, direto para quem foi chamado.
    const m = t.match(MENCAO);
    const alvo = m?.[2].toLowerCase();
    const corpo = m && m.index === 0 ? t.replace(MENCAO, "").trim() : t;
    if (!corpo) return;
    if (alvo === "codey") {
      assistente.enviarTexto(corpo);
      return setTexto("");
    }
    if (alvo && !p.agentes.some((x) => x.provedor === alvo)) return mostrarErro(`O ${NOME_PROVEDOR[alvo as Provedor]} não está neste projeto.`);
    seguir.current = true; // mandou mensagem: volta a acompanhar
    if (await post(alvo ? `${rotaAgente(p.id, alvo as Provedor)}/mensagem` : `/projetos/${p.id}/mensagem`, { texto: corpo })) {
      setTexto("");
      if (!alvo) setVista("conversa"); // o plano espera o ok lá: na Prévia ou no Histórico, parecia que nada aconteceu
    }
  }

  async function passar(de: AgenteResumo, para: AgenteResumo) {
    if (await post(`${rotaAgente(p.id, para.provedor)}/mensagem`, { texto: textoPassagem(de) })) setGaveta(null);
  }

  const doPlano = grupoAtual(grupos(plano?.tarefas ?? []))?.tarefas ?? []; // só o plano de agora: os antigos não entram na conta
  const feitas = doPlano.filter((t) => t.estado === "feito").length;
  const rotulo = gravando
    ? "Ouvindo"
    : estado !== "espera"
      ? { ouvindo: "Ouvindo", pensando: "Pensando", falando: "Falando", espera: "" }[estado]
      : trabalhando.length
        ? `${junta(trabalhando.map((x) => NOME_PROVEDOR[x.provedor]))} trabalhando`
        : plano?.montando
          ? "Montando o plano"
        : pedidos.length
          ? "Esperando você"
        : p.agentes.some((x) => x.status === "erro")
          ? "Parou com erro"
          : `${junta(p.agentes.map((x) => NOME_PROVEDOR[x.provedor]))} ${varios ? "prontos" : "pronto"}`;
  // Com as IAs trabalhando, o plano e os cartões já contam tudo: aqui fica só quem trabalha.
  const legenda = recente ? ultima : plano?.aguardando || plano?.montando || ocupado(p) ? "" : plano && plano.tarefas.length > 0 ? plano.resumo : conversando ? "" : `O que vamos fazer no ${p.nome}?`;

  const rodando = [...linha].reverse().find((e) => e.passo?.acao === "rodar" && e.passo.estado === "fazendo");
  const etapa = faseDoCiclo({ planejando: !!(plano?.montando || plano?.aguardando), trabalhando: trabalhando.length > 0 || pedidos.length > 0, comando: rodando?.passo?.alvo ?? pedido?.pedido.resumo });

  return (
    <div className="oficina-projeto">
      {m ? (
        <div className="oficina-guia com-missao">
          <GuiaDaMissao key={m.missao.id} m={m} guia={guia} pasta={p.pasta} proxima={proxima} onUsarPedido={usarPedido} onMarcar={(i) => missoes.marcar(m, i)} onProxima={() => proxima && onProxima(proxima.id)} onMissoes={onMissoes} onExercicios={onExercicios} aula={aula} />
        </div>
      ) : (
        guia && (
          <div className="oficina-guia">
            <SemMissao onMissoes={onMissoes} />
          </div>
        )
      )}
    <main className={`central projeto${lugar.cabe ? "" : " apertado"}`} data-estado={estado} data-conversando={conversando} data-ferramenta={ferramenta} data-plano={!!noPlano}>
      <section className="palco" ref={palco} aria-label={`IAs do ${p.nome}`}>
        <canvas ref={tela} className="nucleo" role="img" aria-label={`${p.nome}: ${rotulo}${m ? `. Anel: ${m.feitos.length} de ${m.missao.passos.length} passos da missão` : ""}`} />
        {p.agentes.map((x, i) => (
          <button
            key={x.provedor}
            ref={(el) => void (orbitas.current[i] = el)}
            type="button"
            style={{ visibility: "hidden" }}
            className={`orbita vidro${x.permissoes.length || x.status === "erro" || semLogin(x) ? " pede" : ""}${(estreita && conversando) || ferramenta ? " curta" : ""}${arrastando === x.provedor ? " solto" : ""}`}
            aria-label={`${NOME_PROVEDOR[x.provedor]}: ${semLogin(x) ? "sem login" : fazendo(x)}. Ver conta, passos e ações`}
            title="Arraste para mudar de lugar"
            onPointerDown={(e) => {
              if (e.button) return;
              e.currentTarget.setPointerCapture(e.pointerId); // já no toque: um puxão rápido não escapa do cartão
              const pt = lugar.pontos[i];
              arrasto.current = { ia: x.provedor, dx: pt.x - e.clientX, dy: pt.y - e.clientY, x0: e.clientX, y0: e.clientY, moveu: false };
            }}
            onPointerMove={(e) => {
              const a = arrasto.current;
              if (a?.ia !== x.provedor || !e.buttons) return;
              if (!a.moveu && Math.hypot(e.clientX - a.x0, e.clientY - a.y0) < 6) return;
              a.moveu = true;
              setArrastando(x.provedor);
              mover(e.currentTarget, x.provedor, e.clientX + a.dx, e.clientY + a.dy);
            }}
            onPointerUp={() => {
              if (arrasto.current?.moveu) localStorage.setItem(chaveSoltos, JSON.stringify(soltos));
              else arrasto.current = null;
              setArrastando(undefined);
            }}
            onPointerCancel={() => ((arrasto.current = null), setArrastando(undefined))}
            onClick={() => {
              const arrastou = arrasto.current?.moveu;
              arrasto.current = null;
              if (arrastou) return; // soltar o cartão não abre a gaveta
              onAba(x.provedor);
              setGaveta({ ia: x.provedor });
            }}
          >
            <PontoIa ia={x.provedor} ativa={agenteOcupado(x)} />
            <span className="nome">
              <b>{NOME_PROVEDOR[x.provedor]}</b>
              <small>{semLogin(x) ? "Sem login" : fazendo(x)}</small>
            </span>
            {x.permissoes.length > 0 && <span className="selo">{x.permissoes.length}</span>}
          </button>
        ))}
        {!(estreita && (conversando || ferramenta)) && tamanho.w > 0 && (
          <div className="legenda" ref={caixaLegenda} style={{ top: lugar.legenda, left: lugar.cx, visibility: semLugar ? "hidden" : undefined, width: ferramenta ? lugar.inicio - 16 : conversando ? Math.min(tamanho.w * 0.32, 400) : undefined }}>
            <div className="estado" role="status">
              {rotulo}
            </div>
            {legenda && (
              <p className="fala" aria-live="polite">
                {legenda}
              </p>
            )}
            {!ferramenta && <CicloPedido fase={etapa} />}
          </div>
        )}
      </section>

      <div className="cabeca-projeto" ref={cabecalho}>
        <button type="button" className="redondo menor vidro" aria-label={noPlano ? "Voltar à conversa" : "Todos os projetos"} title={noPlano ? "Voltar à conversa" : "Todos os projetos"} onClick={() => (noPlano ? setNoPlano("saindo") : onVoltar())}>
          <ArrowLeft size={17} aria-hidden="true" />
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger className="nome-projeto" title={p.pasta}>
            <h1>{p.nome}</h1>
            <ChevronDown size={16} aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-[60vh] overflow-y-auto">
            {projetos.map((x) => (
              <DropdownMenuItem key={x.id} className="flex items-center gap-2.5" onSelect={() => onAbrir(x.id)}>
                <span className="ias" aria-hidden="true">
                  {x.agentes.map((y) => (
                    <PontoIa key={y.provedor} ia={y.provedor} />
                  ))}
                </span>
                <span className="flex-1">{x.nome}</span>
                <span className="dica">{x.id === p.id ? "Aberto" : NOME_STATUS[x.status]}</span>
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem onSelect={onVoltar}>Todos os projetos</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <span className="flex-1" />
        <Abas nome="Vista do projeto" aba={vista} onAba={(v) => (setNoPlano(null), setVista(v))} opcoes={VISTAS} />
        <span className="flex-1" />
        {ocupado(p) && (
          <button type="button" className="botao vidro" title="Ctrl ." aria-label="Parar as IAs" onClick={() => p.agentes.filter(agenteOcupado).forEach((x) => void post(`${rotaAgente(p.id, x.provedor)}/parar`))}>
            <Square size={13} aria-hidden="true" /> <span className="no-celular-nao">Parar</span>
          </button>
        )}
        <button type="button" className="botao vidro" aria-label="Publicar" title="Publicar na internet" onClick={() => (setVezDePublicar(vezDePublicar + 1), setGaveta("publicar"))}>
          <Globe size={16} aria-hidden="true" /> {!ocupado(p) && <span className="no-celular-nao">Publicar</span>}
        </button>
        <button type="button" className="botao vidro" aria-label={noPlano ? "Voltar à conversa" : "Plano"} onClick={() => setNoPlano(noPlano ? "saindo" : "aberto")}>
          {noPlano ? <MessagesSquare size={16} aria-hidden="true" /> : <Workflow size={16} aria-hidden="true" />} <span className="no-celular-nao">{noPlano ? "Conversa" : "Plano"}</span>
          {!noPlano && doPlano.length > 0 ? `${feitas}/${doPlano.length}` : ""}
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger className="redondo menor vidro" aria-label="Mais ações do projeto">
            <Ellipsis size={17} aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setGaveta("memoria")}>O que o Codey sabe</DropdownMenuItem>
            {p.agentes.length < PROVEDORES.length && <DropdownMenuItem onSelect={() => setGaveta("adicionar")}>Incluir uma IA</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => setGaveta("midia")}>IA de imagem e vídeo</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setLogCompleto(!logCompleto)}>{logCompleto ? "Ocultar avisos longos" : "Ver log completo"}</DropdownMenuItem>
            <DropdownMenuItem disabled={ocupado(p)} onSelect={() => setGaveta("editar")}>
              Editar nome e pasta
            </DropdownMenuItem>
            <DropdownMenuItem disabled={ocupado(p)} onSelect={() => setGaveta("remover")}>
              Tirar do painel
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="lado" style={{ left: lugar.inicio, paddingTop: lugar.topo, "--cabeca": `${lugar.topo ? 0 : tamanho.cab}px` } as CSSProperties}>
        {vista !== "conversa" && <VistaDoProjeto vista={vista} projeto={p} linha={linha} onPedir={usarPedido} />}
        <div
          hidden={vista !== "conversa"}
          ref={conversaRef}
          role="log"
          aria-label={`Conversa de ${p.nome}`}
          className="fluxo"
          onScroll={(e) => {
            // Só subir a conversa para de acompanhar: o conteúdo crescer também dispara este evento, e não é escolha do dono.
            const c = e.currentTarget;
            const perto = c.scrollHeight - c.scrollTop - c.clientHeight < 60;
            if (perto) seguir.current = true;
            else if (c.scrollTop < ultimoTopo.current - 2) seguir.current = false;
            ultimoTopo.current = c.scrollTop;
            setNoFim(perto || seguir.current);
          }}
        >
          <div className="fluxo-dentro" ref={dentroRef}>
            <Conversa
              linha={linha}
              parciais={parciais}
              agentes={p.agentes}
              plano={plano}
              logCompleto={logCompleto}
              projetoId={p.id}
              onComecar={() => void post(`/projetos/${p.id}/coordenador/comecar`)}
              onAjustar={() => campoRef.current?.focus()}
              onPararPlano={() => void post(`/projetos/${p.id}/coordenador/parar`)}
            />
            {juntos.length > 1 && <p className="nota">{junta(juntos.map((x) => NOME_PROVEDOR[x.provedor]))} estão na mesma pasta ao mesmo tempo, sem cópia isolada.</p>}
            {p.agentes.map((x) => {
              const base = rotaAgente(p.id, x.provedor);
              const conta = perfis.find((c) => c.id === x.perfil)?.nome ?? x.perfil;
              const nome = NOME_PROVEDOR[x.provedor];
              if (x.status === "pausado_limite")
                return <AvisoLimite key={x.provedor} projeto={p} agente={x} perfis={perfis} plano={plano} outros={p.agentes.filter((o) => o !== x)} onPassar={(o) => void passar(x, o)} />;
              if (x.status === "em_espera")
                return (
                  <div key={x.provedor} className="chamado">
                    <p>
                      O {nome} está na fila: a conta {conta} passou de 80% de uso e outro projeto tem prioridade. Ele volta sozinho na mesma conta.
                    </p>
                    <button type="button" className="botao" onClick={() => void post(`${base}/liberar`)}>
                      Rodar mesmo assim
                    </button>
                  </div>
                );
              if (x.status === "erro")
                return semLogin(x) || x.log.slice(-3).some((l) => l.texto.includes("sem login")) ? (
                  <div key={x.provedor} className="chamado">
                    <p>
                      O {nome} parou: a conta {conta} está sem login.
                    </p>
                    <button type="button" className="botao claro" onClick={() => onEntrar(x.perfil)}>
                      Entrar na conta
                    </button>
                  </div>
                ) : (
                  <div key={x.provedor} className="chamado">
                    <p>O {nome} parou com erro.</p>
                    <button type="button" className="botao claro" onClick={() => void post(`${base}/mensagem`, { texto: "Corrija o erro e continue." })}>
                      Pedir para corrigir
                    </button>
                  </div>
                );
              return x.filaPendente > 0 ? (
                <p key={x.provedor} className="nota">
                  {x.filaPendente === 1 ? `1 mensagem na fila do ${nome}` : `${x.filaPendente} mensagens na fila do ${nome}`}
                </p>
              ) : null;
            })}
          </div>
        </div>

        <div className="pe" ref={rodape}>
          {conversando && !noFim && (
            <button type="button" className="ir-ao-fim" aria-label="Ir para o fim da conversa" onClick={() => irAoFim(true)}>
              <ArrowDown size={17} aria-hidden="true" />
            </button>
          )}
          {estreita && conversando && !ferramenta && recente && <p className="nota m-0 text-center">{ultima}</p>}
          {pedido && (
            <PedidoPermissao
              key={pedido.pedido.id}
              pedido={pedido.pedido}
              provedor={pedido.x.provedor}
              pasta={pedido.x.pasta || p.pasta}
              outros={pedidos.length - 1}
              onResponder={(ok, sempre) => void responder(p.id, pedido.x.provedor, pedido.pedido.id, ok, sempre)}
            />
          )}
          {faixaVoz}
          {sugestoes.length > 0 && (
            <div role="listbox" aria-label="Falar direto com" className="sugestoes">
              {sugestoes.map((x, i) => (
                <button key={x} type="button" role="option" aria-selected={i === 0} onClick={() => completar(x)}>
                  {x !== "codey" && <PontoIa ia={x as Provedor} />}
                  {x === "codey" ? "Codey" : NOME_PROVEDOR[x as Provedor]}
                </button>
              ))}
            </div>
          )}
          <form
            className="barra vidro"
            onSubmit={(e) => {
              e.preventDefault();
              void enviar();
            }}
          >
            {botaoMic}
            <textarea
              ref={campoRef}
              rows={1}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (sugestoes.length && (e.key === "Tab" || e.key === "Enter")) {
                  e.preventDefault();
                  completar(sugestoes[0]);
                } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault(); // Shift Enter quebra a linha
                  void enviar();
                }
              }}
              aria-label={`Mensagem para ${p.nome}`}
              placeholder={plano?.aguardando ? "Diga ok ou escreva o ajuste" : varios && tamanho.w >= 600 ? "Peça algo. Use @ para falar com uma IA só" : "Peça algo"}
              autoComplete="off"
              enterKeyHint="send"
            />
            <button type="submit" className={`redondo${texto.trim() ? " claro" : ""}`} aria-label="Enviar" disabled={!texto.trim()}>
              <ArrowUp size={19} aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
      {noPlano && (
        <PaginaPlano
          projeto={p}
          plano={plano}
          origem={{ cx: lugar.cx, cy: lugar.cy, r: raio, tom: ultimaAtiva }}
          saindo={noPlano === "saindo"}
          recarregar={() => void recarregar()}
          onFechar={() => setNoPlano("saindo")}
          onSaiu={() => setNoPlano(null)}
          onAjustar={() => {
            setNoPlano("saindo");
            setTimeout(() => campoRef.current?.focus(), 700); // quando a conversa volta
          }}
        />
      )}
      {pendencia && <div className="pendencia">{pendencia}</div>}

      <Gaveta
        aberta={naGaveta ? naGaveta.provedor : typeof gaveta === "string" ? gaveta : undefined}
        titulo={naGaveta ? NOME_PROVEDOR[naGaveta.provedor] : ({ adicionar: "Incluir uma IA", midia: "Imagem e vídeo", memoria: "O que o Codey sabe", editar: "Editar projeto", remover: "Tirar do painel", publicar: "Publicar na internet" }[gaveta as string] ?? "")}
        marca={naGaveta && <PontoIa ia={naGaveta.provedor} ativa={agenteOcupado(naGaveta)} />}
        onFechar={() => setGaveta(null)}
      >
        {naGaveta ? (
          <GavetaIa
            key={naGaveta.provedor}
            projeto={p}
            agente={naGaveta}
            perfis={perfis}
            linha={linha}
            onPassar={(o) => void passar(naGaveta, o)}
            onEntrar={onEntrar}
            onContas={onContas}
            onFechar={() => setGaveta(null)}
          />
        ) : gaveta === "adicionar" ? (
          <FormAgente projeto={p} perfis={perfis} onContas={onContas} onFechar={() => setGaveta(null)} onAdicionado={onAba} />
        ) : gaveta === "midia" ? (
          <FormMidia projeto={p} onFechar={() => setGaveta(null)} />
        ) : gaveta === "memoria" ? (
          <Memoria projeto={p} />
        ) : gaveta === "editar" ? (
          <EditarProjeto projeto={p} onFechar={() => setGaveta(null)} />
        ) : gaveta === "publicar" ? (
          <Publicar
            key={vezDePublicar}
            projeto={p}
            ocupado={ocupado(p)}
            onPedir={(t) => (setGaveta(null), usarPedido(t))}
            onHistorico={() => (setGaveta(null), setNoPlano(null), setVista("historico"))}
          />
        ) : gaveta === "remover" ? (
          <div className={CONFIRMA}>
            Tirar {p.nome} do painel? A pasta e os arquivos continuam no computador.
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                className="botao claro"
                onClick={async () => {
                  const r = await api("DELETE", `/projetos/${p.id}`);
                  if (r.ok) onRemovido();
                  else mostrarErro(r.erro);
                }}
              >
                Tirar do painel
              </button>
              <button type="button" className="botao" onClick={() => setGaveta(null)}>
                Cancelar
              </button>
            </div>
          </div>
        ) : null}
      </Gaveta>
    </main>
    </div>
  );
}
