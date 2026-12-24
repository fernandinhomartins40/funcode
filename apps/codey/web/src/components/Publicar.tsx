import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check, CloudOff, Copy, ExternalLink, Globe, LoaderCircle, QrCode, RefreshCw, TriangleAlert, Upload } from "lucide-react";
import { encode } from "uqr";
import apontando from "@/img/apontando.webp";
import comemorando from "@/img/comemorando.webp";
import pensativo from "@/img/pensativo.webp";
import programando from "@/img/programando.webp";
import { api } from "@/lib/socket";
import { peso, useCloudflare, usePublicar, type Cloudflare } from "@/lib/publicar";
import { quando, quantos } from "@/lib/versoes";
import type { ProjetoResumo } from "../../../src/tipos";
import type { Andamento, AvisoNuvem, EstadoNuvem, EstadoPublicar, Falha, Publicado, Site } from "../../../src/publicar/tipos";
import type { Achado, EstadoVersoes } from "../../../src/versoes/tipos";
import { pedidoDeTirar, RecadoNaTela, type Recado } from "./Historico";

const TOKENS = "https://dash.cloudflare.com/profile/api-tokens";
const AVISO: Record<AvisoNuvem, { texto: string; bom?: boolean; link?: boolean }> = {
  expirou: { texto: "O acesso à Cloudflare venceu ou foi cancelado. Entre de novo. O que está no ar continua no ar." },
  negado: { texto: "O acesso não foi autorizado na Cloudflare. Tente de novo se mudou de ideia." },
  "sem-internet": { texto: "Não consegui falar com a Cloudflare. Confira a internet e tente de novo." },
  indisponivel: { texto: "A Cloudflare não respondeu direito. Tente de novo em alguns minutos." },
  cofre: { texto: "O Windows não guardou o acesso no Gerenciador de Credenciais. Reinicie o computador e tente de novo." },
  saiu: { texto: "Você saiu da Cloudflare neste computador.", bom: true },
  "saiu-so-aqui": { texto: "O token saiu deste computador. Para ele não valer em lugar nenhum, apague também na Cloudflare: abra os três pontos do token Codey e escolha Delete.", bom: true, link: true },
};

interface Props {
  projeto: ProjetoResumo;
  ocupado: boolean;
  onPedir: (texto: string) => void;
  onHistorico: () => void;
}
type Pedido = { nome?: string; confirmo?: boolean; sobrescrever?: string };

export function Publicar({ projeto: p, ocupado, onPedir, onHistorico }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  // A gaveta fechada continua montada até outra abrir: nada de reler por trás.
  const visivel = useCallback(() => !caixa.current?.closest('[data-aberta="false"]'), []);
  const { estado, erro, escolhida, setEscolhida, atualizar, publicando } = usePublicar(p.id, visivel);
  const nuvem = useCloudflare();
  const [recado, setRecado] = useState<Recado>();
  const [comecando, setComecando] = useState(false);
  const [novoNome, setNovoNome] = useState(false);
  const [fechouFalha, setFechouFalha] = useState(false);
  const [aqui, setAqui] = useState(false); // publicou nesta abertura: a comemoração é só dela
  const conta = nuvem.conta;
  const topo = () => caixa.current?.scrollTo({ top: 0 });

  // O servidor descobriu que o acesso não vale mais, ou outra janela mudou a conta.
  const fase = estado?.andamento?.fase;
  useEffect(() => void (fase === "falhou" && nuvem.ler()), [fase, nuvem.ler]);

  if (!estado || !conta)
    return erro ? (
      <Quadro imagem={pensativo} titulo="Não consegui abrir" texto={erro}>
        <button type="button" className="botao claro" onClick={() => void Promise.all([atualizar(), nuvem.ler()])}>
          Tentar de novo
        </button>
      </Quadro>
    ) : (
      <div className="versoes-lendo" role="status" ref={caixa}>
        <span className="sr-only">Olhando o projeto</span>
        <i />
        <i />
      </div>
    );

  async function publicar(pedido: Pedido): Promise<void> {
    if (comecando || publicando) return;
    setComecando(true);
    setRecado(undefined);
    setFechouFalha(true);
    const r = await api<Andamento>("POST", `/projetos/${p.id}/publicar`, { ...pedido, marca: estado!.site?.marca, pasta: estado!.site?.pasta });
    if (r.ok) {
      setAqui(true);
      setNovoNome(false);
      setFechouFalha(false);
    } else {
      const achados = r.dados?.achados as Achado[] | undefined;
      setRecado({ tom: "ruim", texto: r.erro, ...(achados && { achados, refazer: "publique de novo", pedido: { rotulo: "Pedir para a IA tirar", texto: pedidoDeTirar(achados) } }) });
      if (r.dados?.semLogin) void nuvem.ler();
    }
    await atualizar();
    setComecando(false);
    topo();
  }

  const { site, problema, publicado: no, andamento } = estado;
  const falha = fase === "falhou" && !fechouFalha ? andamento!.falha : undefined;
  const nomeExiste = falha?.motivo === "nome-existe" && conta.fase === "dentro";
  const dentro = conta.fase === "dentro";
  const parado = ocupado || comecando;

  let corpo: ReactNode;
  if (publicando) corpo = <Enviando andamento={andamento!} />;
  else if (nomeExiste) corpo = <NomeExiste falha={falha!} parado={parado} onTrocar={(nome) => void publicar({ nome, confirmo: true, sobrescrever: nome })} onOutro={() => (setFechouFalha(true), setNovoNome(true))} />;
  else {
    const semLugar = !no || novoNome || no.outraConta;
    corpo = (
      <>
        {/* Acesso vencido já aparece no pedido de entrar de novo. */}
        {falha && falha.motivo !== "sem-login" && <NaoFoi falha={falha} />}
        {recado && <RecadoNaTela recado={recado} onPedir={onPedir} />}
        {ocupado && (
          <p className="versoes-aviso" role="status">
            <TriangleAlert size={16} aria-hidden="true" />
            <span>A IA está mexendo no projeto. Dá para publicar quando ela terminar.</span>
          </p>
        )}
        {no && !novoNome && <NoAr publicado={no} aqui={aqui && fase === "pronto"} projetoId={p.id} dentro={dentro} parado={parado} podePublicar={!!site && !no.outraConta} comecando={comecando} onPublicar={() => void publicar({})} onMudou={atualizar} />}
        {problema && <Problema problema={problema} onPedir={onPedir} onEscolher={setEscolhida} />}
        {!dentro ? (
          (site || no) && <Conectar conta={conta} nuvem={nuvem} jaNoAr={!!no} />
        ) : (
          site && semLugar && <Primeira key={estado.nomeSugerido} site={site} sugerido={no ? "" : estado.nomeSugerido} trocando={!!no} parado={parado} comecando={comecando} onPublicar={(x) => void publicar(x)} onCancelar={novoNome ? () => setNovoNome(false) : undefined} />
        )}
        {site && dentro && (
          <>
            <Avisos avisos={site.avisos} />
            {(semLugar || no.mudou) && <Salvar projetoId={p.id} marca={site.marca} onHistorico={onHistorico} />}
            <OQueVai site={site} />
          </>
        )}
        {escolhida !== undefined && !no && (
          <button type="button" className="ligacao" onClick={() => setEscolhida(undefined)}>
            Não publicar esta pasta
          </button>
        )}
      </>
    );
  }
  return (
    <div className="faixas publicar" ref={caixa}>
      {corpo}
      {!publicando && no && dentro && !novoNome && !nomeExiste && <Mais publicado={no} projetoId={p.id} parado={parado} temSite={!!site} onNovoNome={() => (setNovoNome(true), setFechouFalha(true), topo())} onMudou={atualizar} />}
      {!publicando && dentro && <Conta conta={conta} onSair={() => void nuvem.pedir("sair").then(topo)} />}
    </div>
  );
}

const Quadro = ({ imagem, titulo, texto, children }: { imagem: string; titulo: string; texto: string; children?: ReactNode }) => (
  <div className="versoes-vazio publicar-quadro">
    <img src={imagem} alt="" width={112} />
    <h3>{titulo}</h3>
    <p>{texto}</p>
    {children && <div className="versoes-botoes">{children}</div>}
  </div>
);

// ---------- Antes de publicar ----------

const TITULO: Record<NonNullable<EstadoPublicar["problema"]>["tipo"], string> = {
  "sem-pagina": "Falta a página inicial",
  montagem: "Este projeto precisa ser montado",
  servidor: "Só a página vai ao ar por aqui",
  "pasta-grande": "Pasta grande demais",
  "muitos-arquivos": "São arquivos demais",
  "arquivo-grande": "Tem arquivo grande demais",
  erro: "Não consegui ler o projeto",
};
const PEDIDO: Partial<Record<NonNullable<EstadoPublicar["problema"]>["tipo"], { rotulo: string; texto: string }>> = {
  "sem-pagina": { rotulo: "Pedir para a IA criar", texto: "Quero publicar este projeto na internet como uma página simples. Deixe a página inicial em index.html, na pasta principal, com caminhos relativos para os outros arquivos. Não use nada que precise de servidor." },
  montagem: { rotulo: "Pedir para a IA montar", texto: "Quero publicar este projeto na internet. Monte a versão final dele (build) e confira se a pasta pronta tem um index.html que funciona sozinho, sem servidor. No fim, me diga em qual pasta ficou." },
  "arquivo-grande": { rotulo: "Pedir para a IA diminuir", texto: "Quero publicar este projeto na internet, e cada arquivo pode ter até 25 MB. Ache os arquivos grandes e diminua as imagens e os vídeos sem estragar o visual. Antes, me diga o que vai mudar." },
};
function Problema({ problema: x, onPedir, onEscolher }: { problema: NonNullable<EstadoPublicar["problema"]>; onPedir: (t: string) => void; onEscolher: (pasta: string) => void }) {
  const pedido = PEDIDO[x.tipo];
  return (
    <Quadro imagem={pensativo} titulo={TITULO[x.tipo]} texto={x.texto}>
      {x.prontas.map((a) => (
        <button key={a.pasta} type="button" className="botao claro publicar-pasta" onClick={() => onEscolher(a.pasta)}>
          {a.pasta ? (
            <span>
              Usar a pasta {a.pasta}
              <small>feita {quando(a.quando).toLowerCase()}</small>
            </span>
          ) : (
            "Publicar só a página"
          )}
        </button>
      ))}
      {pedido && (
        <button type="button" className={`botao${x.prontas.length ? "" : " claro"}`} onClick={() => onPedir(pedido.texto)}>
          {pedido.rotulo}
        </button>
      )}
    </Quadro>
  );
}

function Conectar({ conta, nuvem, jaNoAr }: { conta: EstadoNuvem; nuvem: Cloudflare; jaNoAr: boolean }) {
  const [comToken, setComToken] = useState(false);
  const [erro, setErro] = useState("");
  const aviso = conta.aviso && AVISO[conta.aviso];
  if (conta.fase === "escolher") return <EscolherConta conta={conta} nuvem={nuvem} />;
  return (
    <section className="versoes-painel" aria-labelledby="titulo-conectar">
      {aviso && (
        <p className={`versoes-aviso${aviso.bom ? " bom" : ""}`} role="status">
          {aviso.bom ? <Check size={16} aria-hidden="true" /> : <TriangleAlert size={16} aria-hidden="true" />}
          <span>
            {aviso.texto}{" "}
            {aviso.link && (
              <a href={TOKENS} target="_blank" rel="noreferrer">
                Abrir a Cloudflare
              </a>
            )}
          </span>
        </p>
      )}
      <div className="publicar-topo">
        <div>
          <h3 id="titulo-conectar">{jaNoAr ? "Entre para publicar de novo" : "Coloque no ar"}</h3>
          <p>{jaNoAr ? "Use a mesma conta da Cloudflare de antes." : "A Cloudflare guarda sua página e dá um endereço grátis, na sua conta."}</p>
        </div>
        {!jaNoAr && <img src={apontando} alt="" width={84} />}
      </div>
      {conta.fase === "esperando" ? (
        <>
          <div className="versoes-botoes">
            <a className="botao claro" href={conta.autorizar} target="_blank" rel="noreferrer">
              <ExternalLink size={16} aria-hidden="true" /> Abrir a Cloudflare
            </a>
            <button type="button" className="botao" onClick={() => void nuvem.pedir("cancelar")}>
              Cancelar
            </button>
          </div>
          <p className="github-espera">
            <RefreshCw size={14} aria-hidden="true" />
            <span role="status">Esperando você autorizar no navegador.</span>
          </p>
        </>
      ) : conta.peloSite && !comToken ? (
        <div className="versoes-botoes">
          <button type="button" className="botao claro" onClick={() => void nuvem.pedir("site").then((e) => setErro(e ?? ""))}>
            Entrar na Cloudflare
          </button>
          <button type="button" className="ligacao" onClick={() => setComToken(true)}>
            Usar um token
          </button>
        </div>
      ) : (
        <ColarToken conta={conta} nuvem={nuvem} />
      )}
      {erro && (
        <p className="versoes-erro" role="alert">
          {erro}
        </p>
      )}
    </section>
  );
}

/** Um campo e um pedido à conta: o erro aparece perto do campo. */
function useEnvio(nuvem: Cloudflare, acao: "token" | "conta") {
  const [erro, setErro] = useState("");
  const [fazendo, setFazendo] = useState(false);
  const enviar = async (corpo: object) => {
    if (fazendo) return;
    setFazendo(true);
    setErro("");
    const e = await nuvem.pedir(acao, corpo);
    setErro(e ?? "");
    setFazendo(false);
  };
  return { erro, fazendo, enviar };
}

function ColarToken({ conta, nuvem }: { conta: EstadoNuvem; nuvem: Cloudflare }) {
  const campo = useRef<HTMLInputElement>(null);
  const [tem, setTem] = useState(false);
  const { erro, fazendo, enviar } = useEnvio(nuvem, "token");
  const id = useId();
  return (
    <form
      onSubmit={(ev: FormEvent) => {
        ev.preventDefault();
        const token = campo.current!.value;
        // O token não fica na tela nem na memória dela depois de enviado.
        campo.current!.value = "";
        setTem(false);
        void enviar({ token });
      }}
    >
      <ol className="publicar-passos">
        <li>
          <span>
            <b>Entre na Cloudflare.</b> Ainda não tem conta?{" "}
            <a href="https://dash.cloudflare.com/sign-up" target="_blank" rel="noreferrer">
              Criar grátis
            </a>
          </span>
        </li>
        <li>
          <span>
            <b>Crie um token,</b> a chave que deixa o Codey publicar. A permissão já vem marcada: <i>Cloudflare Pages, Edit</i>. Só confirme até o fim.
          </span>
          <a className="botao claro" href={conta.criarToken} target="_blank" rel="noreferrer">
            <ExternalLink size={16} aria-hidden="true" /> Criar o token
          </a>
        </li>
        <li>
          <label htmlFor={id}>
            <b>Copie e cole aqui.</b>
          </label>
          <div className="versoes-linha">
            <input ref={campo} id={id} type="password" className="campo" autoComplete="off" spellCheck={false} disabled={fazendo} aria-invalid={!!erro} aria-describedby={`${erro ? `${id}-e ` : ""}${id}-n`} onChange={(ev) => setTem(!!ev.target.value.trim())} />
            <button type="submit" className={`botao${tem ? " claro" : ""}`} disabled={fazendo || !tem}>
              {fazendo ? "Conferindo" : "Conectar"}
            </button>
          </div>
        </li>
      </ol>
      {erro && (
        <p className="versoes-erro" id={`${id}-e`} role="alert">
          {erro}
        </p>
      )}
      <p className="guia-nota" id={`${id}-n`}>
        O token fica só no cofre do Windows, neste computador. Ele não abre seus domínios nem pagamentos.
      </p>
    </form>
  );
}

function EscolherConta({ conta, nuvem }: { conta: EstadoNuvem; nuvem: Cloudflare }) {
  const [id, setId] = useState("");
  const { erro, fazendo, enviar } = useEnvio(nuvem, "conta");
  const campo = useId();
  const contas = conta.contas ?? [];
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titulo.current?.focus(), []);
  return (
    <section className="versoes-painel" aria-labelledby="titulo-conta">
      <h3 id="titulo-conta" tabIndex={-1} ref={titulo}>
        {contas.length ? "Em qual conta publicar?" : "Falta o código da sua conta"}
      </h3>
      <p>{contas.length ? "Este acesso abre mais de uma conta da Cloudflare." : "Abra o painel da Cloudflare. No endereço da página, copie as 32 letras e números que vêm logo depois de dash.cloudflare.com/."}</p>
      {contas.length ? (
        <div className="opcoes">
          {contas.map((c) => (
            <button key={c.id} type="button" className="opcao" disabled={fazendo} onClick={() => void enviar({ conta: c.id })}>
              <span>
                <b>{c.nome}</b>
                <small>Termina em {c.id.slice(-6)}</small>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <form onSubmit={(ev: FormEvent) => (ev.preventDefault(), void enviar({ conta: id }))}>
          <label htmlFor={campo}>Código da conta</label>
          <div className="versoes-linha">
            <input id={campo} className="campo" value={id} maxLength={60} autoComplete="off" spellCheck={false} aria-invalid={!!erro} aria-describedby={erro ? `${campo}-e` : undefined} onChange={(ev) => setId(ev.target.value)} />
            <button type="submit" className="botao claro" disabled={fazendo || !id.trim()}>
              {fazendo ? "Conferindo" : "Usar esta conta"}
            </button>
          </div>
        </form>
      )}
      {erro && (
        <p className="versoes-erro" id={`${campo}-e`} role="alert">
          {erro}
        </p>
      )}
      <button type="button" className="ligacao" onClick={() => void nuvem.pedir("cancelar")}>
        Cancelar
      </button>
    </section>
  );
}

function Primeira({ site, sugerido, trocando, parado, comecando, onPublicar, onCancelar }: { site: Site; sugerido: string; trocando: boolean; parado: boolean; comecando: boolean; onPublicar: (p: Pedido) => void; onCancelar?: () => void }) {
  const [nome, setNome] = useState(sugerido);
  const [confirmo, setConfirmo] = useState(false);
  const id = useId();
  // Escrever "Minha Página" já vira o que o endereço aceita.
  const limpar = (x: string) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-/, "").slice(0, 58);
  const final = nome.replace(/-+$/, "");
  return (
    <form
      className="versoes-painel"
      aria-labelledby={`${id}-t`}
      onSubmit={(ev: FormEvent) => {
        ev.preventDefault();
        if (!parado) onPublicar({ nome: final, confirmo });
      }}
    >
      <h3 id={`${id}-t`}>{trocando ? "Publicar em outro endereço" : "Escolha o endereço"}</h3>
      {trocando && <p>O endereço antigo continua no ar até você apagar o site no painel da Cloudflare.</p>}
      <label htmlFor={id}>Nome do site</label>
      <input id={id} className="campo" value={nome} autoComplete="off" spellCheck={false} aria-describedby={`${id}-n`} onChange={(ev) => setNome(limpar(ev.target.value))} />
      <p className="publicar-endereco" id={`${id}-n`} aria-live="polite">
        {final.length >= 3 ? (
          <>
            https://<b>{final}</b>.pages.dev
          </>
        ) : (
          "Use pelo menos 3 letras ou números."
        )}
      </p>
      <label className="versoes-testes">
        <input type="checkbox" checked={confirmo} onChange={(ev) => setConfirmo(ev.target.checked)} />
        <span>
          Entendi: <b>qualquer pessoa com o link vê a página</b>, e os arquivos dela podem ser copiados.
        </span>
      </label>
      <div className="versoes-botoes">
        <button type="submit" className="botao claro" disabled={parado || !confirmo || final.length < 3}>
          <Globe size={17} aria-hidden="true" /> {comecando ? "Conferindo os arquivos" : `Publicar ${quantos(site.total, "arquivo", "arquivos")}`}
        </button>
        {onCancelar && (
          <button type="button" className="botao" onClick={onCancelar}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}

function Avisos({ avisos }: { avisos: string[] }) {
  if (!avisos.length) return null;
  return (
    <section className="publicar-avisos" aria-label="O que pode não funcionar no celular">
      <h3>Confira antes</h3>
      <ul>
        {avisos.map((a) => (
          <li key={a}>
            <TriangleAlert size={15} aria-hidden="true" />
            <span>{a}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Salvar({ projetoId, marca, onHistorico }: { projetoId: string; marca: string; onHistorico: () => void }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let vivo = true;
    void api<EstadoVersoes>("GET", `/projetos/${projetoId}/versoes`).then((r) => vivo && r.ok && setN(r.dados.resumo?.total ?? 0));
    return () => void (vivo = false);
  }, [projetoId, marca]);
  if (!n) return null;
  return (
    <p className="publicar-salvar">
      <span>
        {quantos(n, "arquivo ainda não está", "arquivos ainda não estão")} em uma versão. Salvar antes ajuda a voltar atrás.
      </span>
      <button type="button" className="ligacao" onClick={onHistorico}>
        Salvar versão
      </button>
    </p>
  );
}

function OQueVai({ site }: { site: Site }) {
  return (
    <div className="publicar-listas">
      <details>
        <summary>
          <Upload size={15} aria-hidden="true" />
          <span>
            {quantos(site.total, "arquivo vai", "arquivos vão")} para a internet{site.pasta ? `, da pasta ${site.pasta}` : ""}
          </span>
          <small>{peso(site.bytes)}</small>
        </summary>
        <ul>
          {site.arquivos.map((a) => (
            <li key={a.caminho}>
              <span>{a.caminho}</span>
              <small>{peso(a.tamanho)}</small>
            </li>
          ))}
          {site.total > site.arquivos.length && <li>e mais {site.total - site.arquivos.length}</li>}
        </ul>
      </details>
      {site.fica.length > 0 && (
        <details>
          <summary>
            <CloudOff size={15} aria-hidden="true" />
            <span>{quantos(site.fica.length, "item fica", "itens ficam")} só no computador</span>
          </summary>
          <ul>
            {site.fica.map((a) => (
              <li key={a.caminho}>
                <span>{a.caminho}</span>
                <small>{a.motivo}</small>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

// ---------- Publicando ----------

const FASES: [Andamento["fase"], string][] = [
  ["conferindo", "Conferir os arquivos"],
  ["enviando", "Enviar os arquivos"],
  ["publicando", "Colocar no endereço"],
  ["testando", "Abrir para ver se responde"],
];
function Enviando({ andamento: a }: { andamento: Andamento }) {
  const atual = FASES.findIndex(([f]) => f === a.fase);
  const parte = a.fase === "enviando" && a.bytes ? a.bytesEnviados / a.bytes : 0;
  // O envio é a parte que demora: leva a maior fatia da barra.
  const feito = [2, 10 + parte * 70, 84, 92][atual] ?? 0;
  return (
    <section className="publicar-enviando" aria-labelledby="titulo-enviando">
      <img src={programando} alt="" width={132} />
      <h3 id="titulo-enviando">Publicando seu projeto</h3>
      <div className="publicar-barra" role="progressbar" aria-label="Publicação" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(feito)}>
        <i style={{ width: `${feito}%` }} />
      </div>
      <ol>
        {FASES.map(([f, texto], i) => (
          <li key={f} className={i < atual ? "feito" : i === atual ? "agora" : undefined} aria-current={i === atual ? "step" : undefined}>
            {i < atual ? <Check size={16} aria-hidden="true" /> : i === atual ? <LoaderCircle size={16} aria-hidden="true" /> : <i aria-hidden="true" />}
            <span>{texto}</span>
            {f === "enviando" && i === atual && a.arquivos > 0 && (
              <small>
                {a.enviados} de {a.arquivos}, {peso(a.bytesEnviados)} de {peso(a.bytes)}
              </small>
            )}
          </li>
        ))}
      </ol>
      <p className="sr-only" role="status">
        {FASES[atual]?.[1]}
      </p>
      <p className="guia-nota">Pode fechar esta parte. A publicação continua enquanto o Codey estiver aberto.</p>
    </section>
  );
}

const SEM_REDE = new Set(["sem-internet", "fora-do-ar", "calma"]);
function NaoFoi({ falha }: { falha: Falha }) {
  return (
    <div className="versoes-recado ruim" role="alert">
      {SEM_REDE.has(falha.motivo) ? <CloudOff size={18} aria-hidden="true" /> : <TriangleAlert size={18} aria-hidden="true" />}
      <div>
        <p>
          <b>Não foi ao ar.</b> {falha.texto}
        </p>
      </div>
    </div>
  );
}

function NomeExiste({ falha, parado, onTrocar, onOutro }: { falha: Falha; parado: boolean; onTrocar: (nome: string) => void; onOutro: () => void }) {
  const [digitado, setDigitado] = useState("");
  const id = useId();
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titulo.current?.focus(), []);
  return (
    <form className="versoes-painel" aria-labelledby={`${id}-t`} onSubmit={(ev: FormEvent) => (ev.preventDefault(), digitado.trim() === falha.nome && onTrocar(falha.nome!))}>
      <h3 id={`${id}-t`} ref={titulo} tabIndex={-1}>
        Você já tem um site com este nome
      </h3>
      <p>
        <b>{falha.nome}</b> já existe na sua conta da Cloudflare e não foi criado por este projeto. Nada foi trocado.
      </p>
      <div className="versoes-botoes">
        <button type="button" className="botao claro" onClick={onOutro}>
          Escolher outro nome
        </button>
      </div>
      <details className="publicar-trocar">
        <summary>Quero trocar o que está lá</summary>
        <p>A página que está no ar some e entra a deste projeto. Para confirmar, digite {falha.nome}.</p>
        <label htmlFor={id}>Nome do site</label>
        <div className="versoes-linha">
          <input id={id} className="campo" value={digitado} autoComplete="off" spellCheck={false} onChange={(ev) => setDigitado(ev.target.value)} />
          <button type="submit" className="botao perigo" disabled={parado || digitado.trim() !== falha.nome}>
            Trocar a página
          </button>
        </div>
      </details>
    </form>
  );
}

// ---------- No ar ----------

/** O desenho do QR é feito aqui mesmo: o endereço não passa por nenhum serviço. */
function CodigoQr({ endereco }: { endereco: string }) {
  const { tamanho, caminho } = useMemo(() => {
    const q = encode(endereco, { ecc: "M", border: 4 });
    return { tamanho: q.size, caminho: q.data.flatMap((l, y) => l.map((cheio, x) => (cheio ? `M${x} ${y}h1v1h-1z` : ""))).join("") };
  }, [endereco]);
  return (
    <figure className="publicar-qr">
      <svg viewBox={`0 0 ${tamanho} ${tamanho}`} role="img" aria-label={`Código QR do endereço ${endereco}`} shapeRendering="crispEdges">
        <path d={caminho} fill="#161329" />
      </svg>
      <figcaption>Aponte a câmera do celular para abrir.</figcaption>
    </figure>
  );
}

function NoAr({ publicado: x, aqui, projetoId, dentro, parado, podePublicar, comecando, onPublicar, onMudou }: { publicado: Publicado; aqui: boolean; projetoId: string; dentro: boolean; parado: boolean; podePublicar: boolean; comecando: boolean; onPublicar: () => void; onMudou: () => Promise<void> }) {
  const [copiado, setCopiado] = useState(false);
  const [conferindo, setConferindo] = useState(false);
  const [recado, setRecado] = useState("");
  const titulo = useRef<HTMLHeadingElement>(null);
  const novo = aqui && !x.esperando;
  useEffect(() => void (aqui && titulo.current?.focus({ preventScroll: true })), [aqui]);
  const conferir = async () => {
    if (conferindo) return;
    setConferindo(true);
    const r = await api<EstadoPublicar>("POST", `/projetos/${projetoId}/publicar/conferir`, {});
    await onMudou();
    setRecado(!r.ok ? r.erro : r.dados.publicado?.esperando ? "Ainda não respondeu. Espere mais um pouco." : "");
    setConferindo(false);
  };
  if (!x.quando)
    return (
      <section className="versoes-painel" aria-labelledby="titulo-no-ar">
        <h3 id="titulo-no-ar">O endereço está reservado</h3>
        <p>
          <b>{x.endereco.slice(8)}</b> já é seu, mas a página ainda não chegou lá.
        </p>
        {podePublicar && dentro && (
          <div className="versoes-botoes">
            <button type="button" className="botao claro" disabled={parado} onClick={onPublicar}>
              <Globe size={17} aria-hidden="true" /> {comecando ? "Conferindo os arquivos" : "Publicar agora"}
            </button>
          </div>
        )}
      </section>
    );
  return (
    <section className={`versoes-painel publicar-no-ar${x.mudou ? " mudou" : ""}`} aria-labelledby="titulo-no-ar">
      <div className="publicar-topo">
        <div>
          <h3 id="titulo-no-ar" ref={titulo} tabIndex={-1}>
            {x.esperando ? "Quase lá" : novo ? "Seu projeto está no ar!" : "No ar"}
          </h3>
          <p className="publicar-quando">
            <i className={x.esperando ? "espera" : x.mudou ? "velho" : "vivo"} aria-hidden="true" />
            {x.esperando ? "O envio terminou, falta o endereço responder" : `Publicado ${quando(x.quando).replace(/^\p{Lu}/u, (l) => l.toLowerCase())}`}
          </p>
        </div>
        {novo && <img src={comemorando} alt="" width={84} />}
      </div>
      <a className="publicar-link" href={x.endereco} target="_blank" rel="noreferrer">
        {x.endereco.slice(8)} <ExternalLink size={15} aria-hidden="true" />
      </a>
      {x.esperando ? (
        <>
          <p>Um endereço novo pode levar alguns minutos para funcionar.</p>
          <div className="versoes-botoes">
            <button type="button" className="botao claro" disabled={conferindo || !dentro} onClick={() => void conferir()}>
              <RefreshCw size={16} aria-hidden="true" /> {conferindo ? "Conferindo" : "Conferir de novo"}
            </button>
            {x.mudou && podePublicar && dentro && (
              <button type="button" className="botao" disabled={parado} onClick={onPublicar}>
                <Globe size={17} aria-hidden="true" /> {comecando ? "Conferindo os arquivos" : "Publicar mudanças"}
              </button>
            )}
          </div>
          {recado && (
            <p className="guia-nota" role="status">
              {recado}
            </p>
          )}
        </>
      ) : (
        <>
          {x.mudou && <p role="status">Você mudou o projeto depois disso. Quem abre o link ainda vê a página antiga.</p>}
          <div className="versoes-botoes">
            {x.mudou && podePublicar && dentro ? (
              <button type="button" className="botao claro" disabled={parado} onClick={onPublicar}>
                <Globe size={17} aria-hidden="true" /> {comecando ? "Conferindo os arquivos" : "Publicar mudanças"}
              </button>
            ) : (
              <a className="botao claro" href={x.endereco} target="_blank" rel="noreferrer">
                <ExternalLink size={16} aria-hidden="true" /> Abrir a página
              </a>
            )}
            <button type="button" className="botao" onClick={() => void navigator.clipboard.writeText(x.endereco).then(() => (setCopiado(true), setTimeout(() => setCopiado(false), 2500)))}>
              {copiado ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />} <span aria-live="polite">{copiado ? "Copiado" : "Copiar link"}</span>
            </button>
          </div>
          <details className="publicar-celular" open={novo || undefined}>
            <summary>
              <QrCode size={16} aria-hidden="true" /> Abrir no celular
            </summary>
            <CodigoQr endereco={x.endereco} />
          </details>
        </>
      )}
      {x.outraConta && <p className="guia-nota">Este endereço é de outra conta da Cloudflare. Entre com ela para publicar aqui, ou escolha um endereço novo abaixo.</p>}
    </section>
  );
}

function Mais({ publicado: x, projetoId, parado, temSite, onNovoNome, onMudou }: { publicado: Publicado; projetoId: string; parado: boolean; temSite: boolean; onNovoNome: () => void; onMudou: () => Promise<void> }) {
  const [tirando, setTirando] = useState(false);
  const [fazendo, setFazendo] = useState(false);
  const [erro, setErro] = useState("");
  const botao = useRef<HTMLButtonElement>(null);
  const voltar = () => {
    setTirando(false);
    setErro("");
    requestAnimationFrame(() => botao.current?.focus());
  };
  if (x.outraConta) return null;
  if (!tirando)
    return (
      <div className="publicar-mais">
        {temSite && (
          <button type="button" className="ligacao" onClick={onNovoNome}>
            Usar outro endereço
          </button>
        )}
        <button ref={botao} type="button" className="ligacao" onClick={() => setTirando(true)}>
          Tirar do ar
        </button>
      </div>
    );
  return (
    <div className="versao-confirma" role="group" aria-labelledby="titulo-tirar">
      <h3 id="titulo-tirar">Tirar do ar?</h3>
      {x.daqui ? (
        <p>
          {x.endereco.slice(8)} para de funcionar para todo mundo, e outra pessoa pode ficar com o nome. Os arquivos continuam no seu computador.
        </p>
      ) : (
        <p>Este site já existia antes do Codey, por isso ele não apaga daqui. No painel da Cloudflare, abra Settings e, no fim da página, Delete project.</p>
      )}
      {erro && (
        <p className="versoes-erro" role="alert">
          {erro}{" "}
          <a href={x.painel} target="_blank" rel="noreferrer">
            Abrir o painel
          </a>
        </p>
      )}
      <div className="versoes-botoes">
        {x.daqui ? (
          <button
            type="button"
            className="botao perigo"
            disabled={parado || fazendo}
            onClick={async () => {
              setFazendo(true);
              setErro("");
              const r = await api("POST", `/projetos/${projetoId}/publicar/tirar`, { nome: x.nome });
              if (r.ok) await onMudou();
              else setErro(r.erro);
              setFazendo(false);
            }}
          >
            {fazendo ? "Tirando do ar" : "Tirar do ar"}
          </button>
        ) : (
          <a className="botao claro" href={x.painel} target="_blank" rel="noreferrer">
            <ExternalLink size={16} aria-hidden="true" /> Abrir o painel
          </a>
        )}
        <button type="button" className="botao" autoFocus onClick={voltar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

function Conta({ conta, onSair }: { conta: EstadoNuvem; onSair: () => void }) {
  const [saindo, setSaindo] = useState(false);
  return (
    <footer className="publicar-conta">
      <span>
        Cloudflare: <b>{conta.nome}</b>
      </span>
      {saindo ? (
        <>
          <button type="button" className="ligacao" onClick={onSair}>
            Sair mesmo
          </button>
          <button type="button" className="ligacao" autoFocus onClick={() => setSaindo(false)}>
            Ficar
          </button>
        </>
      ) : (
        <button type="button" className="ligacao" aria-label="Sair da conta da Cloudflare" onClick={() => setSaindo(true)}>
          Sair
        </button>
      )}
    </footer>
  );
}
