import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check, Copy, ExternalLink, Laptop, Presentation, Link2, RefreshCw, Rocket, ShieldCheck, Smartphone, TriangleAlert, Unplug, X } from "lucide-react";
import apontando from "@/img/apontando.webp";
import programando from "@/img/programando.webp";
import { ENDERECO_DO_PORTAL, type AulaNaTela, type EstadoPortal, type Portal } from "@/lib/portal";
import { api } from "@/lib/socket";

const AVISO: Record<NonNullable<EstadoPortal["aviso"]>, { texto: string; bom?: boolean }> = {
  vencido: { texto: "O código venceu. Peça outro." },
  revogado: { texto: "Este computador foi desconectado pelo portal. Isso também acontece quando a senha muda. Conecte de novo quando quiser." },
  "sem-internet": { texto: "Não consegui falar com o portal. Confira a internet e tente de novo." },
  indisponivel: { texto: "O portal ainda não está aceitando computadores. Tente mais tarde." },
  "muitos-pedidos": { texto: "Foram muitos códigos seguidos. Espere alguns minutos." },
  cofre: { texto: "O Windows não guardou a chave no Gerenciador de Credenciais. Reinicie o computador e tente de novo." },
  saiu: { texto: "Computador desconectado. Seus projetos continuam aqui.", bom: true },
  "saiu-so-aqui": { texto: "Desconectado neste computador. Como faltou internet, ele ainda aparece no portal: remova em Perfil, Computadores." },
};

/** Ajustes > Portal: ligar este computador à conta do aluno. */
export function AjustePortal({ portal }: { portal: Portal }) {
  const e = portal.estado;
  if (!e) return <p className="nota mt-6">Carregando.</p>;
  if (e.fase === "codigo") return <Codigo e={e} portal={portal} />;
  if (e.fase === "dentro") return <Conectado e={e} portal={portal} />;
  return <Fora e={e} portal={portal} />;
}

function Aviso({ e }: { e: EstadoPortal }) {
  if (!e.aviso) return null;
  const a = AVISO[e.aviso];
  return (
    <p className={`portal-aviso${a.bom ? " bom" : ""}`} role="status">
      {a.bom ? <Check size={18} aria-hidden="true" /> : <TriangleAlert size={18} aria-hidden="true" />}
      <span>{a.texto}</span>
    </p>
  );
}

function Fora({ e, portal }: { e: EstadoPortal; portal: Portal }) {
  const [nome, setNome] = useState(e.nomePc);
  const pedindo = e.fase === "pedindo";
  const enviar = (ev: FormEvent) => {
    ev.preventDefault();
    if (!pedindo) void portal.pedir("conectar", { nomePc: nome });
  };
  return (
    <section className="portal" aria-labelledby="titulo-portal">
      <Aviso e={e} />
      <div className="portal-painel portal-convite">
        <div>
          <h2 id="titulo-portal">Conecte o Codey ao portal</h2>
          <p>Os passos que você conclui ficam guardados na sua conta, e dá para acompanhar o projeto pelo celular.</p>
          <form onSubmit={enviar}>
            <label htmlFor="nome-pc">Nome deste computador</label>
            <div className="portal-linha">
              <input id="nome-pc" className="campo" value={nome} maxLength={60} autoComplete="off" spellCheck={false} onChange={(ev) => setNome(ev.target.value)} />
              <button type="submit" className="botao claro" disabled={pedindo || !nome.trim()}>
                <Link2 size={17} aria-hidden="true" /> {pedindo ? "Pedindo o código" : "Conectar ao portal"}
              </button>
            </div>
          </form>
        </div>
        <img src={programando} alt="" width={210} />
      </div>
      <OQueSobe />
      {e.passos > 0 && <p className="nota">{passosEsperando(e.passos)} Eles sobem quando você conectar.</p>}
    </section>
  );
}

const passosEsperando = (n: number) => (n === 1 ? "1 passo de missão guardado neste computador." : `${n} passos de missão guardados neste computador.`);

const OQueSobe = () => (
  <ul className="portal-regras">
    <li>
      <Smartphone size={20} aria-hidden="true" />
      <div>
        <b>O que o portal recebe</b>
        <p>Nome do projeto, passo da missão, a conversa e um resumo de cada pedido de permissão. Na missão da aula, também a sua resposta ao convite e o pedido de ajuda. O professor vê só a missão, o passo e a situação.</p>
      </div>
    </li>
    <li>
      <ShieldCheck size={20} aria-hidden="true" />
      <div>
        <b>O que nunca sai daqui</b>
        <p>Seus arquivos, as pastas do computador e as contas das IAs. De longe, ninguém muda permissão nem conta.</p>
      </div>
    </li>
  </ul>
);

const minutos = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

function Codigo({ e, portal }: { e: EstadoPortal; portal: Portal }) {
  const [agora, setAgora] = useState(Date.now());
  const [copiado, setCopiado] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titulo.current?.focus({ preventScroll: true });
    const t = setInterval(() => setAgora(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const codigo = e.codigo ?? "";
  const junto = `${codigo.slice(0, 4)}-${codigo.slice(4)}`;
  const falta = Math.max(0, (e.expiraEm ?? 0) - agora);
  return (
    <section className="portal" aria-labelledby="titulo-codigo">
      <div className="portal-painel portal-codigo">
        <div className="portal-codigo-topo">
          <div>
            <h2 id="titulo-codigo" ref={titulo} tabIndex={-1}>
              Digite este código no portal
            </h2>
            <p>Ele conecta só este computador, {e.nomePc}.</p>
          </div>
          <img src={apontando} alt="" width={96} />
        </div>
        <p className="letras" role="img" aria-label={`Código: ${[...codigo].join(" ")}`}>
          {[...codigo].map((l, i) => (
            <span key={i} aria-hidden="true">
              {l}
            </span>
          ))}
        </p>
        <div className="prazo">
          <i aria-hidden="true">
            <b className={falta < 60_000 ? "acabando" : undefined} style={{ width: `${(falta / 600_000) * 100}%` }} />
          </i>
          <span role="timer">{falta ? `Vale por mais ${minutos(falta)}` : "Conferindo"}</span>
        </div>
        <ol className="portal-passos">
          <li>
            <span className="num" aria-hidden="true">
              1
            </span>
            Entre na sua conta em app.funcode.com.br.
          </li>
          <li>
            <span className="num" aria-hidden="true">
              2
            </span>
            Abra Perfil, Computadores, e digite o código.
          </li>
          <li>
            <span className="num" aria-hidden="true">
              3
            </span>
            Confirme o nome deste computador.
          </li>
        </ol>
        <p>Não passe este código a ninguém. Quem digitar vê a conversa e comanda a IA deste computador.</p>
        <div className="portal-botoes">
          <a className="botao claro" href={ENDERECO_DO_PORTAL} target="_blank" rel="noreferrer">
            <ExternalLink size={17} aria-hidden="true" /> Abrir o portal
          </a>
          <button type="button" className="botao" onClick={() => void navigator.clipboard.writeText(junto).then(() => setCopiado(true))}>
            {copiado ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />} {copiado ? "Copiado" : "Copiar código"}
          </button>
          <button type="button" className="botao" onClick={() => void portal.pedir("cancelar")}>
            Cancelar
          </button>
        </div>
        <p className={`portal-espera${e.semInternet ? " ruim" : ""}`} role="status">
          <RefreshCw size={15} aria-hidden="true" />
          {e.semInternet ? "Sem internet agora. Continuo tentando; o código segue valendo." : "Esperando você confirmar no portal."}
        </p>
      </div>
    </section>
  );
}

const CONEXAO: Record<EstadoPortal["conexao"], { titulo: string; texto: string; cor: "boa" | "espera" | "ruim"; tentar?: boolean }> = {
  ligada: { titulo: "Conectado", texto: "O portal está vendo o projeto aberto.", cor: "boa" },
  conectando: { titulo: "Conectando", texto: "Só um instante.", cor: "espera" },
  desligada: { titulo: "Conectando", texto: "Só um instante.", cor: "espera" },
  "sem-conexao": { titulo: "Reconectando", texto: "Sem internet ou com o portal fora do ar. O Codey funciona normalmente e volta sozinho.", cor: "espera", tentar: true },
  suspensa: { titulo: "Conta suspensa", texto: "O portal pausou o acesso da sua conta. Fale com a equipe. Seus projetos continuam abrindo aqui.", cor: "ruim", tentar: true },
  "outro-lugar": { titulo: "Aberto em outro lugar", texto: "Esta mesma ligação entrou por outro Codey. Tento de novo em um minuto.", cor: "espera", tentar: true },
  excesso: { titulo: "Pausa de um minuto", texto: "Passaram mensagens demais de uma vez. A ligação volta sozinha.", cor: "espera" },
};
const dia = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" });

function Conectado({ e, portal }: { e: EstadoPortal; portal: Portal }) {
  const [saindo, setSaindo] = useState(false);
  const c = CONEXAO[e.conexao];
  return (
    <section className="portal" aria-labelledby="titulo-conectado">
      <Aviso e={e} />
      <div className="portal-painel">
        <div className="portal-quem">
          <span className={`portal-selo ${c.cor}`} aria-hidden="true">
            <Laptop size={26} />
          </span>
          <div>
            <h2 id="titulo-conectado">{e.nome ? `Conectado à conta de ${e.nome}` : "Conectado à sua conta"}</h2>
            <p>{e.nomePc}</p>
          </div>
        </div>
        <div className="portal-situacao" role="status">
          <span className={`ponto ${c.cor}`} aria-hidden="true" />
          <div>
            <b>{c.titulo}</b>
            <p>{c.texto}</p>
          </div>
          {c.tentar && (
            <button type="button" className="botao" onClick={() => void portal.pedir("tentar")}>
              Tentar agora
            </button>
          )}
        </div>
        <dl className="portal-dados">
          <div>
            <dt>Progresso</dt>
            <dd>{e.passos ? (e.passos === 1 ? "1 passo esperando para subir" : `${e.passos} passos esperando para subir`) : "Tudo guardado na conta"}</dd>
          </div>
          {e.acessoAte && (
            <div>
              <dt>Acesso confirmado</dt>
              <dd>Até {dia.format(e.acessoAte)}, mesmo sem internet</dd>
            </div>
          )}
        </dl>
        <div className="portal-sair">
          {saindo ? (
            <>
              <p>O portal deixa de ver este computador. Seus projetos ficam aqui, e dá para conectar de novo com outro código.</p>
              <button type="button" className="botao perigo" onClick={() => void portal.pedir("desconectar")}>
                Desconectar
              </button>
              <button type="button" className="botao" autoFocus onClick={() => setSaindo(false)}>
                Continuar conectado
              </button>
            </>
          ) : (
            <button type="button" className="botao" onClick={() => setSaindo(true)}>
              <Unplug size={17} aria-hidden="true" /> Desconectar este computador
            </button>
          )}
        </div>
      </div>
      <OQueSobe />
    </section>
  );
}

/** O Início abre espaço embaixo em vez de ficar por baixo do cartão. */
function useAltura(onAltura?: (altura: number) => void) {
  const caixa = useRef<HTMLElement>(null);
  useEffect(() => {
    const ro = new ResizeObserver(() => onAltura?.((caixa.current?.offsetHeight ?? 0) + 12));
    ro.observe(caixa.current!);
    return () => (ro.disconnect(), onAltura?.(0));
  }, [onAltura]);
  return caixa;
}

/**
 * O professor abriu uma missão na aula. Chega sem o aluno pedir, então não toma o foco de quem está escrevendo nem
 * responde ao Esc fora dele. Começar pergunta antes ao portal: se a aula acabou, o cartão diz e nada abre.
 */
export function ConviteDaAula({ aula, onComecar, onAltura }: { aula?: AulaNaTela; onComecar: (missao: string) => void; onAltura?: (altura: number) => void }) {
  const [enviando, setEnviando] = useState(false);
  /** Fica na tela mesmo depois de o convite sumir: a pessoa clicou e precisa saber o que houve. */
  const [falha, setFalha] = useState<{ texto: string; de: string; titulo: string }>();
  const c = aula?.convite;
  const mostra = c || falha;
  if (!mostra) return null;
  const acabou = !!falha && c?.id !== falha.de;
  const titulo = acabou ? falha.titulo : c!.missao.titulo;
  const responder = async (resposta: "comecar" | "agora-nao" | "fechar") => {
    setFalha(undefined);
    if (!c) return;
    setEnviando(true);
    const r = await api("POST", "/portal/convite", { convite: c.id, resposta });
    setEnviando(false);
    if (!r.ok) setFalha({ texto: r.erro, de: c.id, titulo: c.missao.titulo ?? "" });
    else if (resposta === "comecar") onComecar(c.missao.id);
  };
  return (
    <CartaoDaAula onAltura={onAltura} onEsc={() => void responder(titulo && !acabou ? "agora-nao" : "fechar")}>
      <header>
        <span className="convite-icone" aria-hidden="true">
          <Presentation size={22} />
        </span>
        <div role="status">
          <p className="cartao-topo">{acabou ? "Missão da aula" : "O professor abriu uma missão"}</p>
          <h2>{titulo || "Este Codey ainda não tem esta missão"}</h2>
          {falha ? (
            <p className="cartao-falha">
              <TriangleAlert size={15} aria-hidden="true" /> {falha.texto}
            </p>
          ) : (
            <p>{titulo ? "Nada abre sem o seu clique. O professor vê em que passo você está, nunca a conversa nem os arquivos." : "Atualize o app para fazer com a turma. Enquanto isso, acompanhe pelo telão."}</p>
          )}
        </div>
      </header>
      <footer>
        {acabou || !titulo ? (
          <button type="button" className="botao claro" onClick={() => void responder("fechar")}>
            Entendi
          </button>
        ) : (
          <>
            <button type="button" className="botao claro" disabled={enviando} onClick={() => void responder("comecar")}>
              {enviando ? "Conferindo" : "Começar"}
            </button>
            <button type="button" className="botao" disabled={enviando} onClick={() => void responder("agora-nao")}>
              Agora não
            </button>
          </>
        )}
      </footer>
    </CartaoDaAula>
  );
}
function CartaoDaAula({ onAltura, onEsc, children }: { onAltura?: (altura: number) => void; onEsc: () => void; children: ReactNode }) {
  const caixa = useAltura(onAltura);
  return (
    <section ref={caixa} className="cartao" aria-label="Missão da aula" onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), onEsc())}>
      {children}
    </section>
  );
}

/** O portal pediu para abrir uma missão: nada abre sem a resposta do aluno. */
export function ConviteMissao({ missao, onAbrir, onFechar, onAltura }: { missao: NonNullable<EstadoPortal["missao"]>; onAbrir: () => void; onFechar: () => void; onAltura?: (altura: number) => void }) {
  const caixa = useAltura(onAltura);
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    caixa.current?.focus({ preventScroll: true });
    // Esc fecha o convite, e Enter nele não aprova um pedido de permissão que esteja por trás.
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        fechar.current();
      } else if (e.key === "Enter" && e.target === caixa.current) e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", tecla, true);
    return () => {
      window.removeEventListener("keydown", tecla, true);
      if (document.contains(antes)) antes?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <section ref={caixa} tabIndex={-1} className="cartao" role="dialog" aria-label="Pedido do portal">
      <header>
        <span className="convite-icone" aria-hidden="true">
          <Rocket size={22} />
        </span>
        <div>
          <h2>{missao.titulo ? `Abrir a missão ${missao.titulo}?` : "Missão ainda não disponível"}</h2>
          <p>{missao.titulo ? "Você escolheu esta missão no portal. O Codey mostra onde ela vai ficar antes de criar qualquer coisa." : `O portal pediu a missão ${missao.id}, que este Codey ainda não tem. Atualize o app e tente de novo.`}</p>
        </div>
        <button type="button" className="redondo menor" aria-label="Fechar" onClick={onFechar}>
          <X size={16} aria-hidden="true" />
        </button>
      </header>
      <footer>
        {missao.titulo && (
          <button type="button" className="botao claro" onClick={onAbrir}>
            Abrir
          </button>
        )}
        <button type="button" className="botao" onClick={onFechar}>
          {missao.titulo ? "Agora não" : "Entendi"}
        </button>
      </footer>
    </section>
  );
}
