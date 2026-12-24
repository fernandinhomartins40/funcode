"use client";

import Link from "next/link";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Check, CircleAlert, CircleCheck, Laptop, LoaderCircle, Monitor, PauseCircle, SendHorizontal, ShieldQuestion, Square, WifiOff, X } from "lucide-react";
import { mensagemDaNuvem, VERSAO_PONTE, type MensagemDaNuvem } from "@funcode/contratos";
import { Vazio } from "@/components/pecas";
import { criarConexaoDaTela, type ConexaoDaTela, type Elo, type Socket } from "./conexao";
import { computadorInicial, INICIAL, lerResumo, reduzir, type Computador, type Operacoes, type Pedido, type Tipo } from "./estado";

/** Título e passos de cada missão publicada, para dizer onde o aluno está. */
export type Missoes = Record<string, { semana: number; titulo: string; passos: string[] }>;

/** Depois disto sem a situação mudar, a tela avisa e deixa tentar de novo. */
const ESPERA_MS = 12_000;
const quando = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

const ELO: Record<Elo, string> = {
  conectando: "Conectando",
  ligada: "Ao vivo",
  reconectando: "Reconectando",
  "sem-internet": "Sem internet",
  pausada: "Pausado",
  sessao: "Sessão encerrada",
  suspensa: "Conta suspensa",
  indisponivel: "Indisponível",
};

export function Acompanhar({ escolhido: daUrl, missoes, avisos }: { escolhido?: string; missoes: Missoes; avisos?: React.ReactNode }) {
  const [estado, agir] = useReducer(reduzir, INICIAL);
  const [elo, setElo] = useState<Elo>("conectando");
  const [escolha, setEscolha] = useState<string>();
  const conexao = useRef<ConexaoDaTela>(null);
  const envio = useRef(0);

  useEffect(() => {
    let esteve = false;
    const c = criarConexaoDaTela({
      pedirBilhete: async () => {
        const r = await fetch("/api/ponte/bilhete", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}", cache: "no-store" });
        return { status: r.status, corpo: await r.json().catch(() => undefined) };
      },
      abrir: (url, protocolos) => new WebSocket(url, protocolos) as unknown as Socket,
      online: () => navigator.onLine,
      aoMudar: (novo) => {
        if (esteve && novo !== "ligada") agir({ tipo: "caiu" });
        esteve = novo === "ligada";
        setElo(novo);
      },
      aoReceber: (mensagem) => agir({ tipo: "chegou", mensagem }),
    });
    conexao.current = c;

    // Aba escondida solta a ligação: sem tela aberta, o pedido vira aviso no celular. No computador, há um minuto de folga.
    let folga: ReturnType<typeof setTimeout> | undefined;
    const aoEsconderOuVoltar = () => {
      clearTimeout(folga);
      if (document.visibilityState === "visible") return c.retomar();
      folga = setTimeout(() => c.pausar(), matchMedia("(pointer: coarse)").matches ? 0 : 60_000);
    };
    const voltouARede = () => c.retomar();
    const caiuARede = () => c.caiuARede();
    const saiu = () => c.pausar();
    document.addEventListener("visibilitychange", aoEsconderOuVoltar);
    addEventListener("online", voltouARede);
    addEventListener("offline", caiuARede);
    addEventListener("pagehide", saiu);
    addEventListener("pageshow", voltouARede);
    c.ligar();
    return () => {
      clearTimeout(folga);
      document.removeEventListener("visibilitychange", aoEsconderOuVoltar);
      removeEventListener("online", voltouARede);
      removeEventListener("offline", caiuARede);
      removeEventListener("pagehide", saiu);
      removeEventListener("pageshow", voltouARede);
      c.encerrar();
    };
  }, []);

  const lista = estado.computadores;
  // Escolhe uma vez, quando a lista chega; depois só a pessoa troca.
  useEffect(() => {
    if (lista?.length && !lista.some((c) => c.id === escolha)) setEscolha(computadorInicial(lista, daUrl));
  }, [lista, escolha, daUrl]);
  const pc = lista?.find((c) => c.id === escolha) ?? (lista && lista.find((c) => c.id === computadorInicial(lista, daUrl)));

  // Cada envio tem o seu prazo.
  const { ops } = estado;
  for (const qual of ["resposta", "parada", "mensagem"] as const) usePrazo(qual, ops[qual], agir);

  const mandar = useCallback(
    (acao: (envio: number) => Parameters<typeof agir>[0], aparelho: string, mensagem: MensagemDaNuvem) => {
      const n = ++envio.current;
      if (!conexao.current?.enviar({ versao: VERSAO_PONTE, tipo: "comando", envio: n, aparelho, mensagem })) {
        agir({ tipo: "nao-saiu", aparelho });
        return false;
      }
      agir(acao(n));
      return true;
    },
    [],
  );

  const anuncio = useAnuncio(lista);

  if (elo === "sessao") {
    return (
      <Vazio titulo="A sua sessão acabou" imagem="pensativo" nivel="h2">
        <p>Entre de novo para continuar acompanhando. O que está no computador continua lá.</p>
        <p><a href="/entrar?proximo=%2Fapp%2Facompanhar" className="btn-primario">Entrar de novo</a></p>
      </Vazio>
    );
  }
  if (elo === "suspensa") {
    return (
      <Vazio titulo="Seu acesso está suspenso" imagem="pensativo" nivel="h2">
        <p>Enquanto isso, não dá para acompanhar nem comandar o computador. Fale com a equipe do Fun Code.</p>
      </Vazio>
    );
  }

  const ligada = elo === "ligada";
  const outroEsperando = lista?.find((c) => c.pedido && c.id !== pc?.id);
  return (
    <div className="space-y-4">
      {/* Sempre na página, para o leitor de tela anunciar o pedido que chegar. */}
      <p role="alert" className="sr-only">{anuncio}</p>

      <FaixaDoElo elo={elo} aoTentar={() => conexao.current?.retomar()} />

      {!lista ? (
        <Esqueleto />
      ) : !pc ? (
        <Vazio titulo="Nenhum computador conectado" imagem="apontando">
          <p>Conecte o Codey do seu PC para acompanhar daqui.</p>
          <p><Link href="/app/perfil/aparelhos" className="btn-primario">Conectar um computador</Link></p>
        </Vazio>
      ) : (
        <>
          {lista.length > 1 && <Escolher lista={lista} atual={pc.id} aoEscolher={setEscolha} />}
          {outroEsperando && (
            <button type="button" onClick={() => setEscolha(outroEsperando.id)} className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl border border-lima bg-painel px-4 py-2 text-left text-sm font-semibold hover:bg-alto">
              <ShieldQuestion aria-hidden="true" className="h-5 w-5 shrink-0 text-lima" />
              <span className="flex-1">{outroEsperando.nome} está esperando uma resposta</span>
              <span className="text-lilas">Ver</span>
            </button>
          )}
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
            <div className="space-y-4">
              {estado.nota?.aparelho === pc.id && <Nota tom={estado.nota.tom} texto={estado.nota.texto} aoFechar={() => agir({ tipo: "limpar-nota" })} />}
              {pc.ligado && pc.pedido && (
                <CartaoDoPedido
                  key={pc.pedido.pedido}
                  pedido={pc.pedido}
                  envio={ops.resposta?.pedido === pc.pedido.pedido ? ops.resposta : undefined}
                  ligada={ligada}
                  aoResponder={(resposta) =>
                    mandar((n) => ({ tipo: "responder", envio: n, aparelho: pc.id, pedido: pc.pedido!.pedido, resposta }), pc.id, {
                      versao: VERSAO_PONTE,
                      tipo: "responder-pedido",
                      pedido: pc.pedido!.pedido,
                      resposta,
                    })
                  }
                />
              )}
              <CartaoDoPc
                pc={pc}
                missoes={missoes}
                ligada={ligada}
                parando={ops.parada?.aparelho === pc.id ? ops.parada : undefined}
                aoParar={(projeto) => mandar((n) => ({ tipo: "parar", envio: n, aparelho: pc.id }), pc.id, { versao: VERSAO_PONTE, tipo: "parar", projeto })}
              />
            </div>
            <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-stretch">
              <Conversa
                key={pc.id}
                pc={pc}
                ligada={ligada}
                op={ops.mensagem?.aparelho === pc.id ? ops.mensagem : undefined}
                devolvida={estado.devolvida?.aparelho === pc.id ? estado.devolvida.texto : undefined}
                aoDevolver={() => agir({ tipo: "devolvida-lida" })}
                aoMandar={(mensagem, texto) => mandar((n) => ({ tipo: "mandar", envio: n, aparelho: pc.id, texto }), pc.id, mensagem)}
              />
            </div>
            {/* No celular, o convite para os avisos vem depois da conversa. */}
            <div className="empty:hidden lg:col-start-1">{avisos}</div>
          </div>
        </>
      )}
    </div>
  );
}

function usePrazo(qual: Tipo, op: Operacoes[Tipo], agir: (a: { tipo: "demorou"; qual: Tipo; envio: number }) => void) {
  const envio = op?.envio;
  useEffect(() => {
    if (envio === undefined) return;
    const t = setTimeout(() => agir({ tipo: "demorou", qual, envio }), ESPERA_MS);
    return () => clearTimeout(t);
  }, [qual, envio, agir]);
}

/** A frase para o leitor de tela, uma vez por pedido novo. */
function useAnuncio(lista: Computador[] | null): string {
  const [frase, setFrase] = useState("");
  const vistos = useRef(new Set<string>());
  useEffect(() => {
    for (const c of lista ?? []) {
      if (!c.pedido || vistos.current.has(c.pedido.pedido)) continue;
      vistos.current.add(c.pedido.pedido);
      setFrase(`Novo pedido em ${c.nome}: ${c.pedido.resumo}`);
    }
  }, [lista]);
  return frase;
}

function FaixaDoElo({ elo, aoTentar }: { elo: Elo; aoTentar: () => void }) {
  const ao = elo === "ligada";
  const texto: Partial<Record<Elo, string>> = {
    reconectando: "A ligação caiu. Tentando de novo.",
    "sem-internet": "Este aparelho está sem internet. A tela volta sozinha quando ela voltar.",
    pausada: "A tela ficou parada por muito tempo.",
    indisponivel: "O acompanhamento está fora do ar. Vamos tentar de novo em um minuto.",
  };
  return (
    <div className="space-y-2">
      <p role="status" className="flex items-center gap-2 text-sm font-semibold text-suave">
        <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${ao ? "bg-lima" : "border-2 border-alerta"}`} />
        {ELO[elo]}
      </p>
      {texto[elo] && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-alerta/50 bg-painel p-4">
          <WifiOff aria-hidden="true" className="h-5 w-5 shrink-0 text-alerta" />
          <p className="flex-1 basis-48 text-sm">{texto[elo]}</p>
          {elo !== "sem-internet" && (
            <button type="button" onClick={aoTentar} className="btn-secundario">{elo === "pausada" ? "Voltar a acompanhar" : "Tentar agora"}</button>
          )}
        </div>
      )}
    </div>
  );
}

function Esqueleto() {
  return (
    <div aria-label="Carregando" className="grid gap-4 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
      <div className="esqueleto h-56" />
      <div className="esqueleto h-80" />
    </div>
  );
}

function Escolher({ lista, atual, aoEscolher }: { lista: Computador[]; atual: string; aoEscolher: (id: string) => void }) {
  return (
    <div role="group" aria-label="Escolher o computador" className="flex flex-wrap gap-2">
      {lista.map((c) => (
        <button
          key={c.id}
          type="button"
          aria-pressed={c.id === atual}
          onClick={() => aoEscolher(c.id)}
          className={`flex min-h-[48px] items-center gap-2.5 rounded-xl px-4 text-sm font-semibold ${c.id === atual ? "bg-roxo text-white" : "bg-painel text-suave hover:bg-alto"}`}
        >
          <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${c.ligado ? "bg-lima" : "border-2 border-contorno"}`} />
          <span className="max-w-[12rem] truncate">{c.nome}</span>
          <span className="sr-only">{c.ligado ? ", ligado" : ", desligado"}</span>
          {c.pedido && <span className="selo-lima">pedido</span>}
        </button>
      ))}
    </div>
  );
}

function Nota({ tom, texto, aoFechar }: { tom: "ok" | "atencao"; texto: string; aoFechar: () => void }) {
  const Icone = tom === "ok" ? CircleCheck : CircleAlert;
  return (
    <div role="status" className={`flex items-center gap-3 rounded-2xl border bg-painel py-1.5 pl-4 pr-1.5 ${tom === "ok" ? "border-lima/50" : "border-alerta/50"}`}>
      <Icone aria-hidden="true" className={`h-5 w-5 shrink-0 ${tom === "ok" ? "text-lima" : "text-alerta"}`} />
      <p className="flex-1 py-2 text-sm font-semibold">{texto}</p>
      <button type="button" onClick={aoFechar} aria-label="Fechar o aviso" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-fraco hover:bg-alto hover:text-texto">
        <X aria-hidden="true" className="h-5 w-5" />
      </button>
    </div>
  );
}

const ACAO: Record<Pedido["acao"], string> = { "mudar-arquivo": "A IA quer mudar arquivos", "rodar-comando": "A IA quer rodar um comando", outra: "A IA pede uma autorização" };

function CartaoDoPedido({ pedido, envio, ligada, aoResponder }: { pedido: Pedido; envio?: Operacoes["resposta"]; ligada: boolean; aoResponder: (r: "permitir" | "negar") => void }) {
  const { texto, soNoPc } = lerResumo(pedido.resumo);
  // Um pedido que acabou de trocar não aceita o toque que era para o anterior.
  const [pronto, setPronto] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setPronto(true), 700);
    return () => clearTimeout(t);
  }, []);
  const enviando = !!envio && envio.fase !== "sem-resposta";
  const travado = !pronto || !ligada || enviando;
  return (
    <section aria-labelledby="pedido" className="rounded-2xl border-2 border-lima bg-painel p-5">
      <div className="flex items-center gap-3">
        <span className="porta grid h-12 w-10 shrink-0 place-items-center bg-lima text-noite">
          <ShieldQuestion aria-hidden="true" className="h-6 w-6" />
        </span>
        <div>
          <p className="text-[13px] font-semibold text-lima">Esperando você</p>
          <h2 id="pedido" className="titulo-painel leading-snug">{ACAO[pedido.acao]}</h2>
        </div>
      </div>
      {texto && <p className="mt-4 whitespace-pre-wrap break-words rounded-xl bg-chao px-3.5 py-3 text-[15px]">{texto}</p>}
      {soNoPc && <p className="mt-3 flex gap-2.5 text-sm text-suave"><Monitor aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-lilas" />Para autorizar, veja no computador: o que será feito não cabe inteiro aqui. Daqui dá para negar.</p>}
      <div className={`mt-4 grid gap-3 ${soNoPc ? "" : "grid-cols-2"}`}>
        <button type="button" onClick={() => aoResponder("negar")} disabled={travado} className="btn-secundario min-h-[52px] disabled:cursor-default">
          <X aria-hidden="true" className="h-5 w-5" /> Negar
        </button>
        {!soNoPc && (
          <button type="button" onClick={() => aoResponder("permitir")} disabled={travado} className="btn-primario min-h-[52px] disabled:cursor-default">
            <Check aria-hidden="true" className="h-5 w-5" /> Autorizar
          </button>
        )}
      </div>
      <p role="status" className="mt-3 text-sm empty:hidden">
        {enviando ? (
          <span className="flex items-center gap-2 text-suave">
            <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
            {envio.fase === "saindo" ? "Enviando a resposta." : "Enviado ao computador. Esperando ele confirmar."}
          </span>
        ) : envio ? (
          <span className="text-alerta">O computador ainda não confirmou. Confira lá: o pedido pode ter sido respondido ou recusado. Você pode tentar de novo.</span>
        ) : null}
      </p>
    </section>
  );
}

const IA = {
  pronta: { texto: "Pronta para o próximo pedido", Icone: CircleCheck, cor: "text-lima" },
  trabalhando: { texto: "Trabalhando no seu pedido", Icone: LoaderCircle, cor: "text-lilas" },
  "esperando-permissao": { texto: "Esperando a sua autorização", Icone: ShieldQuestion, cor: "text-lima" },
  pausada: { texto: "Pausada. Veja o motivo no computador", Icone: PauseCircle, cor: "text-alerta" },
  erro: { texto: "Parou com um erro. Veja no computador", Icone: CircleAlert, cor: "text-perigo" },
} as const;

function CartaoDoPc({ pc, missoes, ligada, parando, aoParar }: { pc: Computador; missoes: Missoes; ligada: boolean; parando?: Operacoes["parada"]; aoParar: (projeto: string) => void }) {
  const s = pc.situacao;
  const ia = s && IA[s.ia];
  const missao = s?.missao && missoes[s.missao.id];
  const podeParar = pc.ligado && !!s?.projeto && (s.ia === "trabalhando" || s.ia === "esperando-permissao");
  const enviando = !!parando && parando.fase !== "sem-resposta";
  return (
    <section aria-labelledby="computador" className="painel">
      <div className="flex items-center gap-4">
        <span className={`porta grid h-14 w-12 shrink-0 place-items-center ${pc.ligado ? "bg-lima text-noite" : "bg-alto text-fraco"}`}>
          <Laptop aria-hidden="true" className="h-6 w-6" />
        </span>
        <div className="flex-1">
          <h2 id="computador" className="break-words text-lg font-bold leading-snug">{pc.nome}</h2>
          <p className={`text-sm ${pc.ligado && ligada ? "text-suave" : "font-semibold text-alerta"}`}>
            {pc.ligado ? (ligada ? "Ligado agora" : "Como estava antes de a ligação cair") : pc.ultimoContato ? `Desligado. Último contato: ${quando.format(new Date(pc.ultimoContato))}` : "Desligado. O Codey ainda não entrou"}
          </p>
        </div>
      </div>

      {!pc.ligado ? (
        <div className="mt-4 flex items-end gap-4 border-t border-linha pt-4">
          <p className="flex-1 text-sm text-suave">
            Ligue o computador e abra o Codey: esta tela atualiza sozinha.
            {s?.projeto && <span className="mt-2 block text-fraco">Último projeto aberto: {s.projeto}</span>}
          </p>
          <img src="/arte/codey-pensativo.webp" alt="" className="h-24 w-auto shrink-0" />
        </div>
      ) : !s ? (
        <p className="mt-4 border-t border-linha pt-4 text-sm text-suave">Esperando o Codey contar o que está fazendo.</p>
      ) : !s.projeto ? (
        <div className="mt-4 border-t border-linha pt-4">
          <p className="font-semibold">Nenhum projeto aberto</p>
          <p className="text-sm text-suave">Abra um projeto no Codey para acompanhar e mandar mensagens.</p>
        </div>
      ) : (
        <dl className="mt-4 space-y-3 border-t border-linha pt-4">
          <div>
            <dt className="text-[13px] text-fraco">Projeto</dt>
            <dd className="break-words font-titulo text-xl font-extrabold">{s.projeto}</dd>
          </div>
          {s.missao && (
            <div>
              <dt className="text-[13px] text-fraco">{missao ? `Missão da semana ${missao.semana}` : "Missão"}</dt>
              <dd className="font-semibold">
                {missao ? `${missao.titulo}: passo ${s.missao.passo} de ${missao.passos.length}` : `Passo ${s.missao.passo}`}
                {missao?.passos[s.missao.passo - 1] && <span className="block text-sm font-normal text-suave">{missao.passos[s.missao.passo - 1]}</span>}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-[13px] text-fraco">A IA agora</dt>
            <dd className="flex items-center gap-2.5 font-semibold" role="status">
              {ia && <ia.Icone aria-hidden="true" className={`h-5 w-5 shrink-0 ${ia.cor} ${s.ia === "trabalhando" ? "animate-spin" : ""}`} />}
              {ia?.texto}
            </dd>
          </div>
        </dl>
      )}

      {podeParar && (
        <>
          <button type="button" onClick={() => aoParar(s!.projeto!)} disabled={!ligada || enviando} className="btn-secundario mt-4 min-h-[48px] w-full">
            <Square aria-hidden="true" className="h-4 w-4 fill-current" /> {enviando ? "Parando" : "Parar a IA"}
          </button>
          {parando?.fase === "sem-resposta" && <p role="status" className="mt-2 text-sm text-alerta">O computador ainda não confirmou que parou. Confira lá ou toque de novo.</p>}
        </>
      )}
    </section>
  );
}

function recusaDoTexto(texto: string): string {
  return /^\s*[/!]/.test(texto) ? "Mensagem que começa com / ou ! é comando do programa: só funciona no computador." : "Não deu para aceitar esse texto. Escreva só com letras, números e pontuação.";
}

function Conversa({ pc, ligada, op, devolvida, aoDevolver, aoMandar }: {
  pc: Computador;
  ligada: boolean;
  op?: Operacoes["mensagem"];
  devolvida?: string;
  aoDevolver: () => void;
  aoMandar: (m: MensagemDaNuvem, texto: string) => boolean;
}) {
  const [texto, setTexto] = useState("");
  const [recusa, setRecusa] = useState("");
  const rolagem = useRef<HTMLDivElement>(null);
  const projeto = pc.situacao?.projeto;
  const pode = ligada && pc.ligado && !!projeto;
  const enviando = !!op && op.fase !== "sem-resposta";

  useEffect(() => {
    if (devolvida === undefined) return;
    setTexto((atual) => atual || devolvida);
    aoDevolver();
  }, [devolvida, aoDevolver]);
  useEffect(() => {
    const r = rolagem.current;
    if (r) r.scrollTop = r.scrollHeight;
  }, [pc.falas.length, op?.envio]);

  const enviar = () => {
    if (!pode || enviando || !texto.trim()) return;
    const lida = mensagemDaNuvem.safeParse({ versao: VERSAO_PONTE, tipo: "mandar-mensagem", projeto, texto });
    if (!lida.success) return setRecusa(recusaDoTexto(texto));
    setRecusa("");
    if (aoMandar(lida.data, texto)) setTexto("");
  };

  return (
    <section aria-labelledby="conversa" className="painel flex flex-col !p-0 lg:sticky lg:top-6 lg:h-[calc(100vh-172px)] lg:min-h-[480px]">
      <div className="border-b border-linha px-5 py-4">
        <h2 id="conversa" className="titulo-painel">Conversa</h2>
        <p className="text-[13px] text-fraco">Aparece daqui em diante. Nada dela fica guardado.</p>
      </div>
      <div ref={rolagem} role="log" aria-label="Falas da conversa" tabIndex={0} className="max-h-[55vh] min-h-[160px] flex-1 space-y-3 overflow-y-auto px-4 py-4 lg:max-h-none">
        {!pc.falas.length && !op ? (
          <div className="grid content-center justify-items-center gap-2 py-2 text-center lg:h-full">
            <img src="/arte/codey-programando.webp" alt="" className="h-24 w-auto" />
            <p className="max-w-xs text-sm text-suave">Nada por aqui ainda. O que foi dito antes de abrir esta tela fica só no computador.</p>
          </div>
        ) : (
          pc.falas.map((f) =>
            f.autor === "lacuna" ? (
              <p key={f.n} className="text-center text-[13px] text-fraco">A ligação parou. O que foi dito nesse intervalo não aparece aqui.</p>
            ) : (
              <div key={f.n} className={`flex ${f.autor === "aluno" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 ${f.autor === "aluno" ? "rounded-br-md bg-roxo text-white" : "rounded-bl-md bg-alto"}`}>
                  <p className={`text-[12px] font-bold ${f.autor === "aluno" ? "text-[#e6e0ff]" : "text-lilas"}`}>{f.autor === "aluno" ? "Você" : "IA"}</p>
                  {/* Texto é texto: o React escapa tudo. */}
                  <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{f.texto}</p>
                </div>
              </div>
            ),
          )
        )}
        {op && (
          <div className="flex justify-end">
            <div className="max-w-[88%] rounded-2xl rounded-br-md border border-dashed border-contorno px-3.5 py-2.5">
              <p className="whitespace-pre-wrap break-words text-[15px] text-suave">{op.texto}</p>
              <p role="status" className={`text-[12px] font-semibold ${op.fase === "sem-resposta" ? "text-alerta" : "text-fraco"}`}>
                {op.fase === "saindo" ? "Enviando" : op.fase === "no-pc" ? "Enviada ao computador, esperando ele confirmar" : "O computador não confirmou. Confira lá antes de mandar de novo"}
              </p>
            </div>
          </div>
        )}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          enviar();
        }}
        className="rounded-b-2xl border-t border-linha p-3"
      >
        <label htmlFor="mensagem" className="sr-only">Mensagem para a IA{projeto ? ` no projeto ${projeto}` : ""}</label>
        <div className="flex items-end gap-2">
          <textarea
            id="mensagem"
            rows={2}
            maxLength={2000}
            value={texto}
            disabled={!pc.ligado || !projeto}
            placeholder={!pc.ligado ? "Computador desligado" : !projeto ? "Abra um projeto no Codey" : "Peça algo à IA"}
            onChange={(e) => (setTexto(e.target.value), setRecusa(""))}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || matchMedia("(pointer: coarse)").matches) return;
              e.preventDefault();
              enviar();
            }}
            aria-describedby="dica-mensagem"
            className="campo resize-none disabled:opacity-60"
          />
          <button type="submit" aria-label="Enviar mensagem" disabled={!pode || enviando || !texto.trim()} className="btn-primario h-[58px] w-14 shrink-0 !px-0 disabled:cursor-default">
            <SendHorizontal aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
        <p id="dica-mensagem" role="status" className={`mt-1.5 text-[13px] ${recusa ? "font-semibold text-alerta" : "text-fraco"}`}>
          {recusa || "Mensagem mandada daqui sempre pede autorização antes de a IA mudar algo."}
        </p>
      </form>
    </section>
  );
}
