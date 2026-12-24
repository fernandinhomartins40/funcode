import { useEffect, useMemo, useRef, useState } from "react";
import { ListaProjetos } from "@/components/ListaProjetos";
import { ProjetoAberto } from "@/components/ProjetoAberto";
import { CommandDialog, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { aoErro, post, responder, useEstado } from "@/lib/socket";
import { avisoFalado, falar, notificar, pedirNotificacaoNoPrimeiroClique, textoFalado } from "@/lib/avisos";
import { agenteAberto, agenteOcupado, ordenar, pedidoDaTela, rotaAgente } from "@/lib/projetos";
import { Button } from "@/components/ui/button";
import { BotaoMicCampo, FaixaVoz } from "@/components/Voz";
import { useVoz } from "@/lib/voz";
import { useFilaAtencao, useResumoAoVoltar } from "@/lib/atencao";
import { useAssistente } from "@/lib/assistente";
import { pararAudio } from "@/lib/reprodutor";
import { BotaoConversa, CampoAssistente, IndicadorEscuta, PainelAssistente, pendencias } from "@/components/Assistente";
import { SemProjetos, useLogin } from "@/components/Gestao";
import { Inicio } from "@/components/Inicio";
import { useInicio } from "@/lib/inicio";
import { Ajustes, SECOES, type Secao } from "@/components/Ajustes";
import { Central } from "@/components/Central";
import { CartaoCodey } from "@/components/CartaoCodey";
import { Fundo } from "@/components/Fundo";
import { OficinaSemProjeto } from "@/components/OficinaSemProjeto";
import { Exercicios } from "@/components/Exercicios";
import { ComecarMissao, Missoes } from "@/components/Missoes";
import { useMissoes, type MissaoNoProjeto } from "@/lib/ensino";
import { Topo, type Aba } from "@/components/Topo";
import { ConviteDaAula, ConviteMissao } from "@/components/Portal";
import { usePortal } from "@/lib/portal";
import { X } from "lucide-react";
import type { ProjetoResumo, Provedor } from "../../src/tipos";

/** O pedido que se vê: o do foco ou o primeiro que não está escondido. */
const pidNaTela = (foco: Element | null) =>
  (foco?.closest<HTMLElement>("[data-pid]") ?? [...document.querySelectorAll<HTMLElement>("[data-pid]")].find((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true })))?.dataset.pid;

// O projeto aberto fica no hash, para o Voltar do navegador funcionar.
const projetoDoHash = () => decodeURIComponent(location.hash.match(/^#projeto-(.+)/)?.[1] ?? "") || undefined;
// Início é a primeira tela; as outras ficam no hash, como o projeto aberto.
const secaoDoHash = () => SECOES.find(([id]) => location.hash === `#${id}`)?.[0]; // partes de Ajustes
const abaDoHash = (): Aba =>
  projetoDoHash() || location.hash === "#projetos" ? "projetos" : location.hash === "#missoes" ? "missoes" : location.hash === "#oficina" ? "oficina" : location.hash === "#exercicios" ? "exercicios" : secaoDoHash() ? "contas" : "central";
const campoDeTexto = (el: Element | null) =>
  el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement | null)?.isContentEditable;

export default function App() {
  const [voz, setVoz] = useState(() => localStorage.getItem("voz") !== "off");
  const [selecionado, setSelecionado] = useState(projetoDoHash);
  const [abas, setAbas] = useState<Record<string, Provedor>>({}); // aba aberta por projeto
  const [busca, setBusca] = useState(false);
  const [aba, setAba] = useState<Aba>(abaDoHash);
  const [secao, setSecao] = useState<Secao>(() => secaoDoHash() ?? "contas");
  const [erro, setErro] = useState<string | null>(null);
  const [agora, setAgora] = useState(Date.now());
  const carregou = useRef(false);

  // RF-18: o microfone do campo e Ctrl Espaço gravam; o botão do topo só liga e desliga os avisos falados.
  const proximoRef = useRef(() => {});
  const abrirRef = useRef<(id: string) => void>(() => {});
  const assistente = useAssistente((id) => abrirRef.current(id)); // "abre o projeto X"
  const gravador = useVoz({
    aberto: aba === "projetos" ? selecionado : undefined, // só o projeto escolhido pelo usuário e à vista conta como "aberto"
    onResposta: (r) => {
      const t = r.intencao.tipo;
      if (t === "proximo") proximoRef.current();
      // O que o roteador rápido não resolve vai para o assistente, que responde falando.
      else if ((t === "pergunta" || t === "status" || t === "nada") && r.texto.trim()) {
        gravador.fechar();
        assistente.enviarTexto(r.texto.trim());
      } else if (voz && (r.intencao.tipo === "pergunta" || r.intencao.tipo === "status" || r.intencao.tipo === "nada")) falar(r.fala);
    },
  });

  const { estado, conectado, recarregar } = useEstado(
    (ev) => {
      // Permissão e erro são falados pela fila de atenção, um por vez (RF-19).
      const texto = textoFalado(ev.texto, ev.provedor);
      if (voz && ev.motivo !== "permissao" && ev.motivo !== "erro") falar(avisoFalado(ev.motivo, projetosRef.current.find((p) => p.id === ev.projetoId), ev.provedor, ev.texto));
      if (document.hidden || ev.motivo === "limite") notificar(texto); // limite: avisa também no celular com a tela aberta
    },
    (ev) => gravador.aoEventoModelo(ev.modelo),
    (ev) => assistente.aoEventoEstado(ev.estado),
    (ev) => login.aoFim(ev.perfil),
  );

  // Microfone sempre ouvindo a palavra de ativação; o indicador do topo, Ctrl Shift Espaço e o atalho global pausam e retomam.
  const transcricaoPronta = gravador.modelo?.estado === "pronto";
  const alternarEscuta = useRef(() => {});
  alternarEscuta.current = () => assistente.alternarEscuta(transcricaoPronta);
  const { ouvirSozinho } = assistente;
  useEffect(() => ouvirSozinho(transcricaoPronta), [ouvirSozinho, transcricaoPronta]);
  const tocandoRef = useRef(false);
  tocandoRef.current = assistente.tocando || assistente.fase === "pensando";
  const pararDeFalar = assistente.pararDeFalar;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) alternarEscuta.current();
      } else if (e.key === "Escape" && tocandoRef.current) {
        // Esc cala o assistente antes de qualquer outra ação do Esc.
        e.preventDefault();
        e.stopImmediatePropagation();
        pararDeFalar();
      }
    };
    window.addEventListener("keydown", onKey, true);
    window.painelVoz = { ...window.painelVoz, alternarEscuta: () => alternarEscuta.current() };
    return () => window.removeEventListener("keydown", onKey, true);
  }, [pararDeFalar]);
  if (estado) carregou.current = true;

  const projetosRef = useRef<ProjetoResumo[]>([]);
  const projetos = useMemo(() => ordenar(estado?.projetos ?? []), [estado]);
  projetosRef.current = projetos;
  const aberto = projetos.find((p) => p.id === selecionado);
  // Voltar à lista fecha o projeto, mas ele continua sendo o que está em uso (amarelo na Central).
  // Guardado: fechar e abrir o app volta ao mesmo projeto, não ao primeiro da lista.
  const ultimoAberto = useRef(localStorage.getItem("ultimo-projeto") ?? undefined);
  if (selecionado) ultimoAberto.current = selecionado;
  useEffect(() => {
    if (selecionado) localStorage.setItem("ultimo-projeto", selecionado);
  }, [selecionado]);
  const emUso = projetos.find((p) => p.id === ultimoAberto.current) ?? projetos[0];
  const login = useLogin(estado?.perfis ?? [], recarregar);
  const primeiroUso = useInicio(!!estado);
  const [focarPedido, setFocarPedido] = useState(false); // fim das boas-vindas: foco no campo do projeto
  const missoes = useMissoes();
  const { guia, mudarGuia: setGuia } = missoes;
  const [comecando, setComecando] = useState<string>(); // missão com a gaveta de começar aberta
  const portal = usePortal();
  const [vistoRevogado, setVistoRevogado] = useState(false);
  const revogado = portal.estado?.aviso === "revogado";
  useEffect(() => setVistoRevogado(false), [revogado]);
  const [alturaCartao, setAlturaCartao] = useState(0); // o cartão do Codey não pode cobrir a fala no Início
  const [alturaConvite, setAlturaConvite] = useState(0);
  const { projetoNaTela } = assistente;
  const naTela = aba === "projetos" ? aberto?.id : undefined;
  useEffect(() => projetoNaTela(naTela), [projetoNaTela, naTela]);
  // Os exercícios da missão recém-terminada, para a tela abrir neles. Sair da tela esquece.
  const [daMissao, setDaMissao] = useState<string[]>();
  useEffect(() => {
    if (aba !== "exercicios") setDaMissao(undefined);
  }, [aba]);
  const irPara = (a: Aba) => {
    setAba(a);
    if (a === "contas") setSecao("contas");
    const hash = a === "central" ? location.pathname + location.search : `#${a}`;
    if (a !== abaDoHash()) history.pushState(null, "", hash);
    if (a === "projetos") setSelecionado(undefined); // a aba é a lista; o projeto abre por cima dela
  };
  abrirRef.current = (id) => abrir(id);
  const novoProjeto = () => assistente.enviarTexto("cria um projeto novo"); // o cartão do Codey pergunta o nome ou a pasta
  // A aba Oficina volta ao projeto em uso; sem projeto, leva às missões, aos projetos ou a um modelo.
  const irNaAba = (a: Aba) => (a === "oficina" && emUso ? abrir(emUso.id) : irPara(a));
  const abrirMissao = async (m: MissaoNoProjeto) => {
    // Voltar a uma missão que o projeto não estava mostrando muda qual está aberta nele; nada é zerado.
    if (m.aberta || (await missoes.comecar({ missao: m.missao.id, projetoId: m.projetoId }))) abrir(m.projetoId);
  };
  const continuarOuComecar = (id: string) => {
    const jaTem = missoes.andamentos.find((a) => a.missao.id === id && !a.terminou);
    if (jaTem) void abrirMissao(jaTem);
    else setComecando(id);
  };
  const irParaSecao = (s: Secao) => {
    setSecao(s);
    setAba("contas");
    if (secaoDoHash() !== s) history.pushState(null, "", `#${s}`);
  };
  const abrir = (id?: string) => {
    // Quem chega por um pedido cai na aba do pedido.
    const p = projetos.find((x) => x.id === id);
    const pede = p?.agentes.find((a) => a.permissoes.length);
    if (p && pede) setAbas((x) => ({ ...x, [p.id]: pede.provedor }));
    setSelecionado(id);
    setAba("projetos");
    if (id !== projetoDoHash() || abaDoHash() !== "projetos") history.pushState(null, "", id ? `#projeto-${encodeURIComponent(id)}` : "#projetos");
  };
  useEffect(() => {
    const f = () => {
      if (abaDoHash() === "projetos") setSelecionado(projetoDoHash()); // a Central e Contas não perdem o projeto aberto
      setAba(abaDoHash());
      setSecao(secaoDoHash() ?? "contas");
    };
    window.addEventListener("popstate", f);
    return () => window.removeEventListener("popstate", f);
  }, []);
  const entrar = (perfilId: string) => {
    void login.entrar(perfilId);
    irParaSecao("contas"); // a espera do login aparece em Contas
  };
  const fila = useFilaAtencao(projetos, voz);
  proximoRef.current = fila.proximo;
  const resumo = useResumoAoVoltar(projetos, voz);

  useEffect(() => {
    localStorage.setItem("voz", voz ? "on" : "off");
    if (!voz) pararAudio();
  }, [voz]);

  useEffect(() => {
    pedirNotificacaoNoPrimeiroClique();
    aoErro(setErro);
    const t = setInterval(() => setAgora(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!erro) return;
    const t = setTimeout(() => setErro(null), 6000);
    return () => clearTimeout(t);
  }, [erro]);

  // Atalhos de teclado. Lidos via ref para não religar o listener a cada evento do servidor.
  // Enter e Esc respondem só ao pedido que se vê (data-pid): nunca a um de outro projeto ou de uma vista escondida.
  const emTela = aba === "projetos" ? aberto : undefined;
  const abasEmTela = aba === "projetos" ? abas : {};
  const podeResponder = aba === "central" || aba === "projetos";
  const teclado = { projetos, aberto: emTela, busca, abas: abasEmTela, abrir, podeResponder, podeParar: aba === "projetos" };
  const atual = useRef(teclado);
  atual.current = teclado;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { projetos, aberto, busca, abas, abrir, podeResponder, podeParar } = atual.current;
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setBusca((b) => !b);
        return;
      }
      if (busca) return;
      if (e.ctrlKey && /^[1-9]$/.test(e.key)) {
        const p = projetos[Number(e.key) - 1];
        if (p) {
          e.preventDefault();
          abrir(p.id);
        }
        return;
      }
      if (e.ctrlKey && e.key === ".") {
        e.preventDefault();
        if (!aberto || !podeParar) return;
        const naAba = agenteAberto(aberto, abas[aberto.id]);
        const alvo = agenteOcupado(naAba) ? naAba : aberto.agentes.find(agenteOcupado);
        if (alvo) void post(`${rotaAgente(aberto.id, alvo.provedor)}/parar`);
        return;
      }
      if (e.ctrlKey || e.altKey || e.metaKey || !podeResponder) return;
      const foco = document.activeElement;
      // Enter em botão ou dentro de menu já tem ação própria.
      // Tecla segurada não aprova nem nega um pedido atrás do outro.
      if (e.repeat || campoDeTexto(foco) || foco?.closest("[role=menu]")) return;
      // Enter em link, aba, opção ou campo de marcar também já tem ação própria: não aprova um pedido junto.
      if (e.key === "Enter" && !foco?.closest("button, a, summary, input, [role]:not([role=log]):not([role=group])")) {
        const q = pedidoDaTela(projetos, pidNaTela(foco));
        if (q) {
          e.preventDefault();
          void responder(q.projeto, q.provedor, q.pid, true);
        }
      }
      if (e.key === "Escape" && !foco?.closest("[role=dialog]")) {
        const q = pedidoDaTela(projetos, pidNaTela(foco));
        if (q) {
          e.preventDefault();
          void responder(q.projeto, q.provedor, q.pid, false);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // O que falta para a voz funcionar: a mesma janela na Central e no projeto.
  const falta = (assistente.aberto && pendencias(assistente, gravador.modelo).alguma) || !!assistente.erro;
  const pendencia = falta ? (
    <>
      <button
        type="button"
        className="redondo menor fechar-pendencia"
        aria-label="Fechar"
        onClick={() => {
          assistente.setAberto(false);
          assistente.limparErro();
        }}
      >
        <X size={16} aria-hidden="true" />
      </button>
      <PainelAssistente a={assistente} transcricao={gravador.modelo} baixarTranscricao={gravador.baixar} />
    </>
  ) : undefined;

  // Primeiro uso: só as boas-vindas, até terminar ou pular.
  if (estado && primeiroUso.inicio && !primeiroUso.inicio.concluidas)
    return (
      <div className="casca">
        <Fundo />
        <Inicio
          inicio={primeiroUso.inicio}
          atualizar={primeiroUso.atualizar}
          perfis={estado.perfis}
          login={login}
          onPronto={(id) => {
            if (!id) return irPara("central");
            setFocarPedido(true);
            abrir(id);
          }}
        />
      </div>
    );

  return (
    <div className="casca">
      <Fundo />
      <Topo
        aba={aba === "projetos" && aberto ? "oficina" : aba}
        onAba={irNaAba}
        guia={aba === "central" || aba === "exercicios" || (aba === "projetos" && aberto) ? guia : undefined}
        onGuia={setGuia}
        conectado={conectado}
        semLogin={(estado?.perfis ?? []).filter((p) => p.logado === false).length}
        voz={voz}
        onVoz={() => setVoz(!voz)}
        onBusca={() => setBusca(true)}
        onPortal={() => irParaSecao("portal")}
        onCodey={() => irParaSecao("voz")}
        escuta={
          aba !== "central" && (
            <>
              <IndicadorEscuta a={assistente} onAlternar={() => alternarEscuta.current()} onPermitir={() => assistente.alternarEscuta(transcricaoPronta)} />
              <BotaoConversa ligado={assistente.conversa} onClick={() => void assistente.ativarConversa(transcricaoPronta)} />
            </>
          )
        }
      />
      {erro && (
        <div role="alert" className="flex items-center gap-3 mx-5 mt-3 rounded-2xl border border-err bg-err-bg px-4 py-2 text-[13px] text-err max-md:mx-3.5">
          <span className="flex-1">{erro}</span>
          <button type="button" className="border-0 bg-transparent text-xs underline" onClick={() => setErro(null)}>
            Fechar
          </button>
        </div>
      )}
      {resumo.aviso && (
        <div role="status" className="relative mx-5 mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-panel px-4 py-2 text-[13px] max-md:mx-3.5">
          <span className="flex-1">{resumo.aviso.texto}</span>
          <Button
            onClick={() => {
              abrir(resumo.aviso!.projetoId);
              resumo.dispensar();
            }}
          >
            Ver {resumo.aviso.nome}
          </Button>
          <Button onClick={resumo.dispensar}>Dispensar</Button>
        </div>
      )}
      {revogado && !vistoRevogado && !(aba === "contas" && secao === "portal") && (
        <div role="status" className="relative mx-5 mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-panel px-4 py-2 text-[13px] max-md:mx-3.5">
          <span className="flex-1 basis-60">Este computador foi desconectado do portal.</span>
          <div className="flex gap-3">
            <Button onClick={() => irParaSecao("portal")}>Conectar de novo</Button>
            <Button onClick={() => setVistoRevogado(true)}>Agora não</Button>
          </div>
        </div>
      )}
      {estado && !primeiroUso.pronto ? (
        <main className="flex flex-1 items-center justify-center text-[13px] text-fg-3">Carregando.</main>
      ) : aba === "central" ? (
        <Central
          projetos={projetos}
          perfis={estado?.perfis ?? []}
          assistente={assistente}
          conectado={conectado || !carregou.current}
          escolhido={emUso?.id}
          onEscolher={(id) => {
            ultimoAberto.current = id;
            setAgora(Date.now()); // redesenha com o novo em amarelo
          }}
          // Primeiro toque: fala com o Codey. Segundo toque, ouvindo: "terminei", ele responde na hora. Nunca desliga o
          // microfone (isso é o indicador "Ouvindo" no topo): desligado aqui, o "Codey" falado parava de funcionar.
          onMic={() => (assistente.fase === "ouvindo" ? assistente.terminarFala() : void assistente.ativarConversa(transcricaoPronta))}
          onAbrir={abrir}
          onNovo={novoProjeto}
          voz={
            assistente.estado?.modelos.fala.estado === "baixando" || gravador.modelo?.estado === "baixando"
              ? "baixando"
              : assistente.estado && gravador.modelo && pendencias(assistente, gravador.modelo).faltaModelo
                ? "falta"
                : undefined
          }
          onBaixarVoz={() => {
            void assistente.baixar();
            if (gravador.modelo?.estado !== "pronto") gravador.baixar();
          }}
          semConta={!!estado && !estado.perfis.some((p) => p.logado !== false)}
          onContas={() => irPara("contas")}
          guia={guia}
          missoes={missoes}
          onContinuar={(m) => void abrirMissao(m)}
          onComecar={setComecando}
          onMissoes={() => irPara("missoes")}
          reserva={assistente.cartao ? alturaCartao : alturaConvite}
          onProjetos={() => irPara("projetos")}
          pendencia={
            <>
              {pendencia}
              <FaixaVoz voz={gravador} />
            </>
          }
        />
      ) : aba === "contas" && estado ? (
        <Ajustes
          secao={secao}
          onSecao={irParaSecao}
          perfis={estado.perfis}
          projetos={projetos}
          login={login}
          recarregar={recarregar}
          assistente={assistente}
          transcricao={gravador.modelo}
          baixarTranscricao={gravador.baixar}
          avisos={voz}
          onAvisos={() => setVoz(!voz)}
          primeiroUso={primeiroUso}
          portal={portal}
        />
      ) : aba === "missoes" ? (
        <Missoes dados={missoes} projetos={projetos} onComecar={setComecando} onAbrir={(m) => void abrirMissao(m)} />
      ) : aba === "oficina" ? (
        <OficinaSemProjeto perfis={estado?.perfis ?? []} temProjetos={projetos.length > 0} onMissoes={() => irPara("missoes")} onProjetos={() => irPara("projetos")} onContas={() => irPara("contas")} onCriado={abrir} />
      ) : aba === "exercicios" ? (
        <Exercicios guia={guia} daMissao={daMissao} />
      ) : aberto ? (
        <ProjetoAberto
          key={aberto.id}
          projeto={aberto}
          projetos={projetos}
          agente={agenteAberto(aberto, abas[aberto.id])}
          perfis={estado?.perfis ?? []}
          assistente={assistente}
          gravando={gravador.fase === "ouvindo"}
          faixaVoz={<FaixaVoz voz={gravador} />}
          pendencia={pendencia}
          botaoMic={<BotaoMicCampo voz={gravador} />}
          onAba={(provedor) => setAbas((x) => ({ ...x, [aberto.id]: provedor }))}
          onAbrir={abrir}
          onContas={() => irPara("contas")}
          onVoltar={() => irPara("projetos")}
          onRemovido={async () => {
            await recarregar();
            irPara("projetos");
          }}
          onEntrar={entrar}
          focarPedido={focarPedido}
          onFocado={() => setFocarPedido(false)}
          missoes={missoes}
          aula={portal.estado?.aula}
          onProxima={setComecando}
          onMissoes={() => irPara("missoes")}
          onExercicios={(ids) => {
            setDaMissao(ids);
            irPara("exercicios");
          }}
        />
      ) : projetos.length > 0 ? (
        <ListaProjetos projetos={projetos} agora={agora} onAbrir={abrir} onNovo={novoProjeto} fila={{ posicao: fila.posicao, total: fila.total, onProximo: fila.proximo }} />
      ) : (
        <div className="janela">
          {estado ? (
            <main className="flex min-h-0 min-w-0 flex-1 flex-col">
              <SemProjetos perfis={estado.perfis} onNovoProjeto={novoProjeto} onContas={() => irPara("contas")} />
              {pendencia}
              <FaixaVoz voz={gravador} />
              <CampoAssistente onEnviar={assistente.enviarTexto} botaoMic={<BotaoMicCampo voz={gravador} />} outraAcao />
            </main>
          ) : (
            <main className="flex flex-1 items-center justify-center text-[13px] text-fg-3">Carregando projetos.</main>
          )}
        </div>
      )}

      {assistente.cartao && <CartaoCodey key={assistente.cartao.id} cartao={assistente.cartao} onEscolher={assistente.escolher} onFechar={assistente.fecharCartao} onAltura={setAlturaCartao} />}
      <ComecarMissao
        missao={comecando ? missoes.achar(comecando) : undefined}
        dados={missoes}
        projetos={projetos}
        perfis={estado?.perfis ?? []}
        onFechar={() => setComecando(undefined)}
        onContas={() => (setComecando(undefined), irPara("contas"))}
        onComecou={(id) => {
          setComecando(undefined);
          abrir(id);
        }}
      />
      {!assistente.cartao && !comecando && portal.estado?.missao && (
        <ConviteMissao
          key={portal.estado.missao.id}
          missao={portal.estado.missao}
          onAltura={setAlturaConvite}
          onFechar={() => void portal.pedir("missao")}
          onAbrir={() => {
            const id = portal.estado!.missao!.id;
            void portal.pedir("missao");
            continuarOuComecar(id);
          }}
        />
      )}
      {!assistente.cartao && !comecando && !portal.estado?.missao && <ConviteDaAula aula={portal.estado?.aula} onAltura={setAlturaConvite} onComecar={continuarOuComecar} />}
      <CommandDialog open={busca} onOpenChange={setBusca}>
        <CommandInput placeholder="Buscar projeto" aria-label="Buscar projeto" />
        <CommandList>
          <CommandEmpty>Nenhum projeto encontrado.</CommandEmpty>
          {[
            { nome: "Novo projeto", acao: novoProjeto },
            { nome: "Missões", acao: () => irPara("missoes") },
            { nome: "Modelos de projeto", acao: () => irPara("oficina") },
            { nome: "Exercícios", acao: () => irPara("exercicios") },
            { nome: "Contas", acao: () => irPara("contas") },
            { nome: "Conectar ao portal", acao: () => irParaSecao("portal") },
          ].map((c) => (
            <CommandItem
              key={c.nome}
              value={c.nome}
              onSelect={() => {
                c.acao();
                setBusca(false);
              }}
            >
              <span className="flex-1">{c.nome}</span>
            </CommandItem>
          ))}
          {projetos.map((p, i) => (
            <CommandItem
              key={p.id}
              value={`${p.nome} ${p.id}`}
              onSelect={() => {
                abrir(p.id);
                setBusca(false);
              }}
            >
              <span className={`dot s-${p.status} mt-0 shrink-0`} aria-hidden="true" />
              <span className="flex-1 truncate">{p.nome}</span>
              {i < 9 && <span className="kbd">Ctrl {i + 1}</span>}
            </CommandItem>
          ))}
        </CommandList>
      </CommandDialog>
    </div>
  );
}
