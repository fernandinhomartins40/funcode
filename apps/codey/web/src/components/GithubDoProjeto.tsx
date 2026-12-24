import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check, CloudUpload, Copy, ExternalLink, Globe, Lock, RefreshCw, TriangleAlert } from "lucide-react";
import apontando from "@/img/apontando.webp";
import { api } from "@/lib/socket";
import { mostrar, quantos, type Github } from "@/lib/versoes";
import type { ProjetoResumo } from "../../../src/tipos";
import type { AvisoConta, EstadoConta, EstadoVersoes } from "../../../src/versoes/tipos";

const AVISO: Record<AvisoConta, { texto: string; bom?: boolean }> = {
  expirou: { texto: "O GitHub pediu para entrar de novo. Suas versões continuam neste computador." },
  negado: { texto: "O acesso foi negado no GitHub. Peça outro código se mudou de ideia." },
  venceu: { texto: "O código venceu. Peça outro." },
  "sem-internet": { texto: "Não consegui falar com o GitHub. Confira a internet e tente de novo." },
  indisponivel: { texto: "O GitHub não aceitou o pedido agora. Tente mais tarde." },
  cofre: { texto: "O Windows não guardou o acesso no Gerenciador de Credenciais. Reinicie o computador e entre de novo." },
  saiu: { texto: "Você saiu do GitHub neste computador.", bom: true },
  "saiu-so-aqui": { texto: "Você saiu neste computador. Como faltou internet, tire também o acesso do Codey em github.com, Settings, Applications." },
};
const PAGINA_DO_CODIGO = "https://github.com/login/device";

interface Props {
  projeto: ProjetoResumo;
  estado: EstadoVersoes;
  github: Github;
  parado: boolean;
  enviando: boolean;
  onEnviar: () => void;
  onEnviarPelaIa: () => void;
  onMudou: () => Promise<unknown>;
}

/** A parte do GitHub no Histórico: um passo por vez, até o projeto ter para onde enviar. */
export function GithubDoProjeto(props: Props) {
  const { conta, pedir } = props.github;
  const [trocando, setTrocando] = useState(false);
  const [colando, setColando] = useState(false);
  if (!conta) return null;
  const r = props.estado.repositorio;
  const ligado = r && r !== "outro-site" ? r : undefined;
  const aviso = conta.aviso && AVISO[conta.aviso];
  const mudou = async () => {
    await props.onMudou();
    setTrocando(false);
    setColando(false);
  };
  const cancelar = trocando ? () => setTrocando(false) : undefined;
  let corpo: ReactNode;
  if (conta.fase === "codigo") corpo = <Codigo conta={conta} onCancelar={() => void pedir("cancelar")} />;
  else if (ligado && !trocando) corpo = <Ligado {...props} conta={conta} repositorio={ligado} onTrocar={() => setTrocando(true)} />;
  else if (conta.fase === "sem-app")
    corpo = (
      <>
        <p>Entrar pelo GitHub ainda não está ligado neste Codey. Suas versões ficam no computador, e dá para enviar com a ajuda da IA: crie um repositório vazio no site do GitHub, sem README, e cole o endereço dele.</p>
        <Endereco projeto={props.projeto} trocar={!!r} onLigado={mudou} onCancelar={cancelar} />
      </>
    );
  else if (conta.fase !== "dentro")
    corpo = (
      <>
        <p>Uma cópia das versões fora deste computador. Você entra com um código, na página do próprio GitHub.</p>
        {colando ? (
          <Endereco projeto={props.projeto} trocar={!!r} onLigado={mudou} onCancelar={() => setColando(false)} />
        ) : (
          <div className="versoes-botoes">
            <button type="button" className="botao claro" disabled={conta.fase === "pedindo"} onClick={() => void pedir("entrar")}>
              {conta.fase === "pedindo" ? "Pedindo o código" : "Entrar no GitHub"}
            </button>
            <a className="botao" href="https://github.com/signup" target="_blank" rel="noreferrer">
              Criar conta grátis
            </a>
            <button type="button" className="ligacao" onClick={() => setColando(true)}>
              Já tenho o endereço
            </button>
          </div>
        )}
      </>
    );
  else if (conta.autorizado === false) corpo = <DarAcesso conta={conta} onConferir={() => pedir("conferir")} />;
  else
    corpo = colando ? (
      <Endereco projeto={props.projeto} trocar={!!r} onLigado={mudou} onCancelar={() => setColando(false)} />
    ) : (
      <Criar {...props} conta={conta} trocar={!!r} onLigado={mudou} onColar={() => setColando(true)} onCancelar={cancelar} />
    );
  return (
    <section className="versoes-painel github" aria-labelledby="titulo-github">
      {conta.fase !== "codigo" && (
        <header>
          <h3 id="titulo-github">{ligado && !trocando ? "No GitHub" : trocando ? "Trocar o repositório" : "Guardar no GitHub"}</h3>
          {conta.fase === "dentro" && <Conta conta={conta} onSair={() => void pedir("sair")} />}
        </header>
      )}
      {aviso && conta.fase !== "codigo" && (
        <p className={`versoes-aviso${aviso.bom ? " bom" : ""}`} role="status">
          {aviso.bom ? <Check size={16} aria-hidden="true" /> : <TriangleAlert size={16} aria-hidden="true" />}
          <span>{aviso.texto}</span>
        </p>
      )}
      {r === "outro-site" && <p className="guia-nota">Este projeto já está ligado a um endereço que não é do GitHub. Ligar aqui troca esse endereço.</p>}
      {corpo}
    </section>
  );
}

function Conta({ conta, onSair }: { conta: EstadoConta; onSair: () => void }) {
  const [saindo, setSaindo] = useState(false);
  return saindo ? (
    <span className="github-conta">
      <button type="button" className="ligacao" onClick={onSair}>
        Sair mesmo
      </button>
      <button type="button" className="ligacao" autoFocus onClick={() => setSaindo(false)}>
        Ficar
      </button>
    </span>
  ) : (
    <span className="github-conta">
      <span>{conta.nome}</span>
      <button type="button" className="ligacao" aria-label={`Sair da conta ${conta.nome} do GitHub`} onClick={() => setSaindo(true)}>
        Sair
      </button>
    </span>
  );
}

function Ligado({ estado: e, conta, github, repositorio: r, parado, enviando, onEnviar, onEnviarPelaIa, onTrocar }: Props & { conta: EstadoConta; repositorio: { dono: string; nome: string }; onTrocar: () => void }) {
  const falta = e.faltaEnviar;
  const semApp = conta.fase === "sem-app";
  return (
    <>
      <div className="github-repo">
        <div>
          <a href={`https://github.com/${r.dono}/${r.nome}`} target="_blank" rel="noreferrer">
            {r.dono}/{r.nome} <ExternalLink size={14} aria-hidden="true" />
          </a>
          <p role="status">{falta ? quantos(falta, "versão para enviar", "versões para enviar") : e.versoes.length ? "Todas as versões estão lá" : "Salve a primeira versão para enviar"}</p>
        </div>
        {falta > 0 &&
          (conta.fase === "dentro" ? (
            <button type="button" className="botao claro" disabled={parado} onClick={onEnviar}>
              <CloudUpload size={17} aria-hidden="true" /> {enviando ? "Enviando" : "Enviar ao GitHub"}
            </button>
          ) : semApp ? (
            <button type="button" className="botao claro" disabled={parado} onClick={onEnviarPelaIa}>
              {enviando ? "Conferindo" : "Pedir para a IA enviar"}
            </button>
          ) : (
            <button type="button" className="botao claro" disabled={conta.fase === "pedindo"} onClick={() => void github.pedir("entrar")}>
              {conta.fase === "pedindo" ? "Pedindo o código" : "Entrar para enviar"}
            </button>
          ))}
      </div>
      {conta.fase === "dentro" && conta.autorizado === false && <DarAcesso conta={conta} onConferir={() => github.pedir("conferir")} />}
      {semApp && falta > 0 && <p className="guia-nota">Entrar pelo GitHub ainda não está ligado neste Codey. O pedido vai para a conversa, e antes eu confiro se há segredo.</p>}
      <button type="button" className="ligacao" onClick={onTrocar}>
        Usar outro repositório
      </button>
    </>
  );
}

function DarAcesso({ conta, onConferir }: { conta: EstadoConta; onConferir: () => Promise<void> }) {
  const [conferindo, setConferindo] = useState(false);
  return (
    <>
      <p>Você entrou. Falta dizer ao GitHub que o Codey pode guardar projetos na sua conta. Na página que abre, escolha a sua conta e confirme.</p>
      <div className="versoes-botoes">
        <a className="botao claro" href={conta.linkDeAcesso} target="_blank" rel="noreferrer">
          <ExternalLink size={16} aria-hidden="true" /> Dar acesso no GitHub
        </a>
        <button type="button" className="botao" disabled={conferindo} onClick={() => (setConferindo(true), void onConferir().finally(() => setConferindo(false)))}>
          {conferindo ? "Conferindo" : "Já dei o acesso"}
        </button>
      </div>
    </>
  );
}

const minutos = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
function Codigo({ conta, onCancelar }: { conta: EstadoConta; onCancelar: () => void }) {
  const [agora, setAgora] = useState(Date.now());
  const [copiado, setCopiado] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titulo.current?.focus({ preventScroll: true });
    mostrar(titulo.current?.closest("section") ?? null);
    const t = setInterval(() => setAgora(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const codigo = conta.codigo ?? "";
  const falta = Math.max(0, (conta.expiraEm ?? 0) - agora);
  return (
    <div className="github-codigo">
      <div className="github-codigo-topo">
        <div>
          <h3 id="titulo-github" ref={titulo} tabIndex={-1}>
            Digite este código no GitHub
          </h3>
          <p>Abra a página, entre na sua conta e confirme. Só digite o código que está aqui.</p>
        </div>
        <img src={apontando} alt="" width={84} />
      </div>
      <p className="github-letras" role="img" aria-label={`Código: ${[...codigo].join(" ")}`}>
        <span aria-hidden="true">{codigo}</span>
      </p>
      <div className="versoes-botoes">
        <a className="botao claro" href={PAGINA_DO_CODIGO} target="_blank" rel="noreferrer">
          <ExternalLink size={16} aria-hidden="true" /> Abrir o GitHub
        </a>
        <button type="button" className="botao" onClick={() => void navigator.clipboard.writeText(codigo).then(() => setCopiado(true))}>
          {copiado ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />} {copiado ? "Copiado" : "Copiar código"}
        </button>
        <button type="button" className="botao" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
      <p className={`github-espera${conta.semInternet ? " ruim" : ""}`}>
        <RefreshCw size={14} aria-hidden="true" />
        <span role="status">{conta.semInternet ? "Sem internet agora. Continuo tentando." : "Esperando você confirmar."}</span>
        <span role="timer">{falta ? `Vale por mais ${minutos(falta)}` : ""}</span>
      </p>
    </div>
  );
}

type Falha = { erro: string; dados?: Record<string, unknown> };
/** Um pedido de ligar ou criar: guarda o erro para mostrar perto do campo. */
function usePedido(rota: string, onLigado: () => Promise<unknown>) {
  const [erro, setErro] = useState<Falha>();
  const [fazendo, setFazendo] = useState(false);
  const pedir = async (corpo: object) => {
    if (fazendo) return;
    setFazendo(true);
    setErro(undefined);
    const r = await api("POST", rota, corpo);
    if (r.ok) await onLigado();
    else setErro(r);
    setFazendo(false);
  };
  return { erro, fazendo, pedir };
}

function Endereco({ projeto, trocar, onLigado, onCancelar }: { projeto: ProjetoResumo; trocar: boolean; onLigado: () => Promise<unknown>; onCancelar?: () => void }) {
  const [endereco, setEndereco] = useState("");
  const { erro, fazendo, pedir } = usePedido(`/projetos/${projeto.id}/github/ligar`, onLigado);
  const id = useId();
  return (
    <form
      onSubmit={(ev: FormEvent) => {
        ev.preventDefault();
        void pedir({ endereco, trocar });
      }}
    >
      <label htmlFor={id}>Endereço do repositório</label>
      <div className="versoes-linha">
        <input id={id} className="campo" value={endereco} placeholder="https://github.com/seu-nome/minha-pagina" autoComplete="off" spellCheck={false} aria-invalid={!!erro} aria-describedby={erro ? `${id}-e` : undefined} onChange={(ev) => setEndereco(ev.target.value)} />
        <button type="submit" className="botao claro" disabled={fazendo || !endereco.trim()}>
          {fazendo ? "Ligando" : "Ligar ao projeto"}
        </button>
        {onCancelar && (
          <button type="button" className="botao" onClick={onCancelar}>
            Cancelar
          </button>
        )}
      </div>
      {erro && (
        <p className="versoes-erro" id={`${id}-e`} role="alert">
          {erro.erro}
        </p>
      )}
    </form>
  );
}

function Criar({ projeto, estado, conta, trocar, onLigado, onColar, onCancelar }: Props & { conta: EstadoConta; trocar: boolean; onLigado: () => Promise<unknown>; onColar: () => void; onCancelar?: () => void }) {
  const [nome, setNome] = useState(estado.nomeSugerido);
  const [publico, setPublico] = useState(false);
  const [confirmo, setConfirmo] = useState(false);
  const { erro, fazendo, pedir } = usePedido(`/projetos/${projeto.id}/github/criar`, onLigado);
  const id = useId();
  return (
    <form
      className="github-criar"
      onSubmit={(ev: FormEvent) => {
        ev.preventDefault();
        void pedir({ nome, publico, confirmo: publico && confirmo, trocar });
      }}
    >
      <p>Um repositório é a pasta deste projeto no GitHub, com todas as versões.</p>
      <div>
        <label htmlFor={id}>Nome do repositório</label>
        <input id={id} className="campo" value={nome} maxLength={100} autoComplete="off" spellCheck={false} aria-invalid={erro?.dados?.campo === "nome"} aria-describedby={erro ? `${id}-e` : undefined} onChange={(ev) => setNome(ev.target.value)} />
      </div>
      <fieldset>
        <legend>Quem pode ver</legend>
        <label className={publico ? undefined : "marcada"}>
          <input type="radio" name={`${id}-v`} checked={!publico} onChange={() => setPublico(false)} />
          <Lock size={18} aria-hidden="true" />
          <span>
            <b>Privado</b>Só você e quem você convidar. É o melhor para começar.
          </span>
        </label>
        <label className={publico ? "marcada" : undefined}>
          <input type="radio" name={`${id}-v`} checked={publico} onChange={() => setPublico(true)} />
          <Globe size={18} aria-hidden="true" />
          <span>
            <b>Público</b>Qualquer pessoa na internet vê os arquivos e as versões.
          </span>
        </label>
      </fieldset>
      {publico && (
        <label className="versoes-testes github-confirmo">
          <input type="checkbox" checked={confirmo} onChange={(ev) => setConfirmo(ev.target.checked)} />
          <span>Entendi: todos podem ver o projeto, e também o nome e o e-mail que assinam cada versão.</span>
        </label>
      )}
      {erro && (
        <p className="versoes-erro" id={`${id}-e`} role="alert">
          {erro.erro}
          {erro.dados?.semAcesso === true && (
            <a href={conta.linkDeAcesso} target="_blank" rel="noreferrer">
              Dar acesso no GitHub
            </a>
          )}
        </p>
      )}
      <div className="versoes-botoes">
        <button type="submit" className="botao claro" disabled={fazendo || !nome.trim() || (publico && !confirmo)}>
          {fazendo ? "Criando" : publico ? "Criar público" : "Criar repositório"}
        </button>
        {onCancelar && (
          <button type="button" className="botao" onClick={onCancelar}>
            Cancelar
          </button>
        )}
        <button type="button" className="ligacao" onClick={onColar}>
          Usar um que já existe
        </button>
      </div>
    </form>
  );
}
