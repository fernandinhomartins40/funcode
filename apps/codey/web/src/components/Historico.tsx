import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Archive, Check, ChevronDown, CloudUpload, KeyRound, RotateCcw, Save, TriangleAlert } from "lucide-react";
import pensativo from "@/img/pensativo.webp";
import { frase as fraseDoPasso } from "@/lib/conversa";
import { hora, NOME_PROVEDOR } from "@/lib/projetos";
import { api } from "@/lib/socket";
import { mostrar, quando, quantos, useGithub, useVersoes } from "@/lib/versoes";
import type { EntradaLinha, ProjetoResumo } from "../../../src/tipos";
import type { Achado, Envio, EstadoVersoes, Mudanca, Resumo, TrechoMudado, Versao } from "../../../src/versoes/tipos";
import { GithubDoProjeto } from "./GithubDoProjeto";

/** O que a tela diz depois de uma ação. Some na próxima. */
export type Recado = { tom: "bom" | "ruim"; texto: string; achados?: Achado[]; refazer?: string; pedido?: { rotulo: string; texto: string }; link?: { rotulo: string; url: string } };

export function Historico({ projeto, linha, ocupado, onPedir }: { projeto: ProjetoResumo; linha: EntradaLinha[]; ocupado: boolean; onPedir: (texto: string) => void }) {
  const [parte, setParte] = useState<"versoes" | "atividade">("versoes");
  return (
    <div className="historico">
      <header className="historico-topo">
        <h2>{parte === "versoes" ? "Versões" : "Atividade"}</h2>
        <div className="segmentos" role="group" aria-label="O que mostrar no histórico">
          <button type="button" aria-pressed={parte === "versoes"} onClick={() => setParte("versoes")}>
            Versões
          </button>
          <button type="button" aria-pressed={parte === "atividade"} onClick={() => setParte("atividade")}>
            Atividade
          </button>
        </div>
      </header>
      {parte === "versoes" ? <Versoes projeto={projeto} ocupado={ocupado} onPedir={onPedir} /> : <Atividade linha={linha} />}
    </div>
  );
}

/** Os pedidos e os passos das IAs, do mais novo para o mais antigo. */
function Atividade({ linha }: { linha: EntradaLinha[] }) {
  const itens = linha
    .filter((e) => e.passo || e.tipo === "voce")
    .slice(-60)
    .reverse()
    .map((e) => {
      if (!e.passo) return { e, texto: `Você pediu: ${e.texto.split("\n")[0]}` };
      const f = fraseDoPasso(e);
      return { e, texto: `${NOME_PROVEDOR[e.agente]}: ${[f.texto, f.alvo].filter(Boolean).join(" ")}${e.passo.estado === "erro" ? " (falhou)" : ""}` };
    });
  if (!itens.length) return <p className="historico-nada">Nada ainda. Os pedidos e o que a IA fizer aparecem aqui.</p>;
  return (
    <ol className="atividade">
      {itens.map(({ e, texto }) => (
        <li key={e.n}>
          <time>{hora(e.quando)}</time>
          {texto}
        </li>
      ))}
    </ol>
  );
}

function Versoes({ projeto: p, ocupado, onPedir }: { projeto: ProjetoResumo; ocupado: boolean; onPedir: (texto: string) => void }) {
  const { estado: e, erro, atualizar } = useVersoes(p.id, ocupado);
  const github = useGithub();
  const [recado, setRecado] = useState<Recado>();
  const [fazendo, setFazendo] = useState<"salvar" | "enviar" | "voltar" | "ligar">();
  const rota = `/projetos/${p.id}/versoes`;

  /** Uma ação por vez. O recado novo aparece junto com o estado já relido. */
  async function agir(qual: NonNullable<typeof fazendo>, f: () => Promise<Recado | undefined>): Promise<void> {
    if (fazendo) return;
    setFazendo(qual);
    setRecado(undefined);
    const novo = await f();
    await atualizar();
    setFazendo(undefined);
    setRecado(novo);
  }
  const falhou = (r: { erro: string; dados?: Record<string, unknown> }): Recado => {
    const achados = r.dados?.achados as Achado[] | undefined;
    const teste = r.dados?.teste as { nome: string; erro: string } | undefined;
    return {
      tom: "ruim",
      texto: r.erro,
      ...(achados && { achados, pedido: { rotulo: "Pedir para a IA tirar", texto: pedidoDeTirar(achados) } }),
      ...(teste && { pedido: { rotulo: "Pedir para a IA consertar", texto: `Os testes do projeto (${teste.nome}) falharam. Descubra o motivo e conserte, sem apagar os testes.${teste.erro ? `\n\n${teste.erro}` : ""}` } }),
    };
  };
  const enviarAgora = async (salvou: boolean) => {
    const r = await api<Envio>("POST", `${rota}/enviar`, {});
    if (!r.ok) return falhou(r);
    if (r.dados.situacao === "sem-login" || r.dados.situacao === "sem-permissao") void github.pedir("conferir");
    return recadoDoEnvio(r.dados, e, github.conta?.linkDeAcesso, salvou);
  };
  const conta = github.conta;
  const podeEnviar = conta?.fase === "dentro" && !!e?.repositorio && e.repositorio !== "outro-site";

  if (!e)
    return erro ? (
      <Vazio titulo="Não consegui ler as versões" texto={erro}>
        <button type="button" className="botao claro" onClick={() => void atualizar()}>
          Tentar de novo
        </button>
      </Vazio>
    ) : (
      <div className="versoes-lendo" role="status">
        <span className="sr-only">Lendo as versões do projeto</span>
        <i />
        <i />
        <i />
      </div>
    );
  if (e.problema) return <Problema problema={e.problema} onPedir={onPedir} onConferir={() => void atualizar()} />;

  return (
    <div className="versoes">
      {ocupado && (
        <p className="painel-alerta" role="status">
          <TriangleAlert size={16} aria-hidden="true" />
          <span>A IA está mexendo no projeto. Salvar e voltar esperam ela terminar.</span>
        </p>
      )}
      <Salvar
        key={e.versoes[0]?.id ?? "primeira"}
        estado={e}
        resumo={e.resumo!}
        parado={ocupado || !!fazendo}
        fazendo={fazendo === "salvar" || fazendo === "enviar"}
        envia={podeEnviar}
        onSalvar={(frase, testar) =>
          agir("salvar", async () => {
            const r = await api("POST", `${rota}/salvar`, { frase, testar, marca: e.resumo!.marca });
            if (!r.ok) return falhou(r);
            if (podeEnviar) return enviarAgora(true);
            return { tom: "bom", texto: "Versão salva neste computador." };
          })
        }
      />
      {recado && <RecadoNaTela recado={recado} onPedir={onPedir} />}
      <GithubDoProjeto
        projeto={p}
        estado={e}
        github={github}
        parado={ocupado || !!fazendo}
        enviando={fazendo === "enviar"}
        onEnviar={() => void agir("enviar", () => enviarAgora(false))}
        onMudou={() => agir("ligar", async () => undefined)}
        onEnviarPelaIa={() =>
          void agir("enviar", async () => {
            const r = await api("POST", `${rota}/conferir`, {});
            if (!r.ok) return falhou(r);
            const x = e.repositorio;
            if (x && x !== "outro-site") onPedir(`Envie ao GitHub as versões que já estão salvas neste projeto, com git push -u origin HEAD, para https://github.com/${x.dono}/${x.nome}. Não mude arquivos nem use --force. Se o GitHub tiver algo que aqui não tem, pare e me explique.`);
            return undefined;
          })
        }
      />
      <Lista
        estado={e}
        projetoId={p.id}
        parado={ocupado || !!fazendo}
        onVoltar={(v) =>
          agir("voltar", async () => {
            const r = await api<{ guardou: boolean; criou: boolean }>("POST", `${rota}/voltar`, { versao: v.id });
            if (!r.ok) return falhou(r);
            const falta = r.dados.criou && podeEnviar ? " Falta enviar esta volta ao GitHub." : "";
            return { tom: "bom", texto: `O projeto voltou para “${v.frase}”.${r.dados.guardou ? " O que estava sem salvar foi para Guardados." : ""}${falta}` };
          })
        }
        onTrazer={(g) =>
          agir("voltar", async () => {
            const r = await api<{ guardou: boolean }>("POST", `${rota}/trazer`, { guardado: g });
            if (!r.ok) return falhou(r);
            return { tom: "bom", texto: `Os arquivos guardados voltaram para a pasta, ainda sem salvar.${r.dados.guardou ? " O que estava aberto antes também foi guardado." : ""}` };
          })
        }
      />
    </div>
  );
}

export const pedidoDeTirar = (achados: Achado[]) => {
  const lugares = [...new Set(achados.map((a) => (a.linha ? `${a.arquivo}, linha ${a.linha}` : a.arquivo)))].slice(0, 8).join("; ");
  const antigas = achados.some((a) => a.versao);
  return antigas
    ? `Há um segredo em versões salvas que ainda não foram enviadas ao GitHub: ${lugares}. Refaça só essas versões, sem o segredo e com as mesmas frases. Antes, crie um ramo de segurança com git branch. Não envie nada e não escreva o segredo na conversa.`
    : `Há um segredo no projeto: ${lugares}. Tire do código e leia de um arquivo .env, que não vai para o GitHub. Se for uma página simples, que não tem como esconder uma chave, me avise e sugira outro jeito. Não escreva o segredo na conversa.`;
};

function recadoDoEnvio(x: Envio, e: EstadoVersoes | undefined, acesso: string | undefined, salvou: boolean): Recado {
  if (x.situacao === "enviado") return { tom: "bom", texto: x.versoes === 1 ? (salvou ? "Versão salva e enviada ao GitHub." : "Versão enviada ao GitHub.") : `${x.versoes} versões enviadas ao GitHub.` };
  if (x.situacao === "ja-estava") return { tom: "bom", texto: x.texto };
  if (x.situacao === "segredo") return { tom: "ruim", texto: x.texto, achados: x.achados, pedido: { rotulo: "Pedir para a IA tirar", texto: pedidoDeTirar(x.achados) } };
  const r = e?.repositorio && e.repositorio !== "outro-site" ? `https://github.com/${e.repositorio.dono}/${e.repositorio.nome}` : "";
  return {
    tom: "ruim",
    texto: `${salvou ? "Versão salva neste computador. " : ""}${x.texto}`,
    ...(x.situacao === "github-na-frente" && { pedido: { rotulo: "Pedir para a IA juntar", texto: `O repositório ${r} tem versões que este computador não tem. Baixe e junte com as daqui, sem apagar nada dos dois lados e sem usar --force. Se as duas partes mudaram a mesma linha, me mostre e pergunte. No fim, me diga em poucas linhas o que mudou.` } }),
    ...(x.situacao === "sem-permissao" && acesso && { link: { rotulo: "Dar acesso no GitHub", url: acesso } }),
  };
}

export function RecadoNaTela({ recado: r, onPedir }: { recado: Recado; onPedir: (texto: string) => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => mostrar(caixa.current), [r]);
  const palpite = r.achados?.some((a) => ["chave ou passe", "senha", "chave ou senha"].includes(a.tipo));
  return (
    <div ref={caixa} className={`versoes-recado ${r.achados ? "segredo" : r.tom}`} role={r.tom === "bom" ? "status" : "alert"}>
      {r.achados ? <KeyRound size={18} aria-hidden="true" /> : r.tom === "bom" ? <Check size={18} aria-hidden="true" /> : <TriangleAlert size={18} aria-hidden="true" />}
      <div>
        <p>{r.texto}</p>
        {r.achados && (
          <>
            <ul>
              {r.achados.map((a, i) => (
                <li key={i}>
                  <b>{a.arquivo}</b>
                  {a.linha > 0 && `, linha ${a.linha}`}
                  <span>
                    {a.tipo}
                    {a.amostra && <code>{a.amostra}</code>}
                    {a.versao && ` na versão “${a.versao}”`}
                  </span>
                </li>
              ))}
            </ul>
            <p>Tire do arquivo e {r.refazer ?? "salve de novo"}. Se a chave já foi vista por alguém, troque por outra no site onde ela foi criada.</p>
            {palpite && (
              <p>
                Não é um segredo? Escreva <code>codey: nao e segredo</code> em um comentário na mesma linha.
              </p>
            )}
          </>
        )}
        {(r.pedido || r.link) && (
          <div className="versoes-botoes">
            {r.pedido && (
              <button type="button" className="botao claro" onClick={() => onPedir(r.pedido!.texto)}>
                {r.pedido.rotulo}
              </button>
            )}
            {r.link && (
              <a className="botao claro" href={r.link.url} target="_blank" rel="noreferrer">
                {r.link.rotulo}
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const Vazio = ({ titulo, texto, children }: { titulo: string; texto: string; children?: ReactNode }) => (
  <div className="versoes-vazio">
    <img src={pensativo} alt="" width={120} />
    <h3>{titulo}</h3>
    <p>{texto}</p>
    {children && <div className="versoes-botoes">{children}</div>}
  </div>
);

const PROBLEMA: Record<NonNullable<EstadoVersoes["problema"]>["tipo"], { titulo: string; pedido?: string }> = {
  "sem-git": { titulo: "Falta o Git neste computador" },
  "dentro-de-outro": { titulo: "Esta pasta é de outro projeto" },
  "ligado-a-outro": { titulo: "O Git desta pasta é de outra pasta" },
  "pasta-grande": { titulo: "Pasta grande demais" },
  "no-meio": { titulo: "Há uma junção pela metade", pedido: "O Git deste projeto está no meio de uma junção de versões. Me diga em poucas linhas o que está pendente e me pergunte se é para terminar ou desistir. Não apague nada antes da minha resposta." },
  "sem-ramo": { titulo: "O projeto está fora do ramo principal", pedido: "O Git deste projeto está parado em uma versão antiga, fora de um ramo. Volte para o ramo principal sem perder o que não está salvo. Antes de fazer, me diga o que vai mudar." },
  erro: { titulo: "Não consegui abrir as versões" },
};
function Problema({ problema, onPedir, onConferir }: { problema: NonNullable<EstadoVersoes["problema"]>; onPedir: (t: string) => void; onConferir: () => void }) {
  const p = PROBLEMA[problema.tipo];
  return (
    <Vazio titulo={p.titulo} texto={problema.texto}>
      {p.pedido && (
        <button type="button" className="botao claro" onClick={() => onPedir(p.pedido!)}>
          Pedir ajuda à IA
        </button>
      )}
      <button type="button" className="botao" onClick={onConferir}>
        Conferir de novo
      </button>
    </Vazio>
  );
}

// ---------- Salvar ----------

const ROTULO = { novo: "Novo", mudado: "Mudado", apagado: "Apagado" };
const POUCOS = 6;
function Arquivos({ mudancas, total }: { mudancas: Mudanca[]; total: number }) {
  const [todos, setTodos] = useState(false);
  const lista = todos ? mudancas : mudancas.slice(0, POUCOS);
  return (
    <>
      <ul className="versoes-arquivos">
        {lista.map((m) => (
          <li key={m.caminho}>
            <span className={`como ${m.como}`}>{ROTULO[m.como]}</span>
            <span className="caminho">{m.caminho}</span>
          </li>
        ))}
      </ul>
      {total > POUCOS && (
        <button type="button" className="ligacao" aria-expanded={todos} onClick={() => setTodos(!todos)}>
          {todos ? "Mostrar menos" : `Ver todos os ${total}`}
        </button>
      )}
      {todos && total > mudancas.length && <p className="guia-nota">A lista mostra os primeiros {mudancas.length}.</p>}
    </>
  );
}

function Salvar({ estado: e, resumo: r, parado, fazendo, envia, onSalvar }: { estado: EstadoVersoes; resumo: Resumo; parado: boolean; fazendo: boolean; envia: boolean; onSalvar: (frase: string, testar: boolean) => Promise<unknown> }) {
  const [frase, setFrase] = useState<string>();
  const [testar, setTestar] = useState<boolean>();
  const id = useId();
  const texto = frase ?? r.sugestao;
  const comTestes = testar ?? e.testarAntes;
  const enviar = (ev: FormEvent) => {
    ev.preventDefault();
    if (!parado && texto.trim()) void onSalvar(texto, comTestes);
  };
  if (!r.total)
    return e.versoes.length ? (
      <p className="versoes-em-dia">
        <Check size={18} aria-hidden="true" /> Tudo que está na pasta já faz parte da última versão.
      </p>
    ) : (
      <Vazio titulo="Ainda não há o que salvar" texto="Peça algo à IA. Quando o projeto tiver o primeiro arquivo, ele aparece aqui para virar uma versão." />
    );
  return (
    <form className="versoes-painel" onSubmit={enviar} aria-labelledby={`${id}-t`}>
      <h3 id={`${id}-t`}>{quantos(r.total, "arquivo ainda não salvo", "arquivos ainda não salvos")}</h3>
      <Arquivos mudancas={r.mudancas} total={r.total} />
      {r.mudancas.some((m) => m.caminho === ".gitignore" && m.como === "novo") && <p className="guia-nota">O .gitignore é a lista do que nunca entra nas versões.</p>}
      {r.soAqui.length > 0 && <p className="guia-nota">{r.soAqui.slice(0, 4).join(", ")} {r.soAqui.length === 1 ? "fica" : "ficam"} só neste computador: {r.soAqui.length === 1 ? "é arquivo" : "são arquivos"} de segredo.</p>}
      {r.outroGit.length > 0 && <p className="guia-nota">{r.outroGit.slice(0, 4).join(", ")} não {r.outroGit.length === 1 ? "entra" : "entram"}: já {r.outroGit.length === 1 ? "tem" : "têm"} um Git próprio.</p>}
      <label htmlFor={`${id}-f`}>O que mudou nesta versão</label>
      <div className="versoes-linha">
        <input id={`${id}-f`} className="campo" value={texto} maxLength={200} autoComplete="off" disabled={fazendo} onChange={(ev) => setFrase(ev.target.value)} />
        <button type="submit" className="botao claro" disabled={parado || texto.trim().length < 3}>
          <Save size={17} aria-hidden="true" /> {fazendo ? (envia ? "Salvando e enviando" : "Salvando") : envia ? "Salvar e enviar" : "Salvar versão"}
        </button>
      </div>
      {e.testes.length > 0 && (
        <label className="versoes-testes">
          <input type="checkbox" checked={comTestes} disabled={fazendo} onChange={(ev) => setTestar(ev.target.checked)} />
          <span>
            Rodar os testes do projeto antes <code>{e.testes.join(", ")}</code>
          </span>
        </label>
      )}
    </form>
  );
}

// ---------- Lista de versões ----------

function Lista({ estado: e, projetoId, parado, onVoltar, onTrazer }: { estado: EstadoVersoes; projetoId: string; parado: boolean; onVoltar: (v: Versao) => Promise<unknown>; onTrazer: (id: string) => Promise<unknown> }) {
  const [todas, setTodas] = useState(false);
  if (!e.versoes.length) return null;
  const mudou = !!e.resumo?.total;
  const lista = todas ? e.versoes : e.versoes.slice(0, 20);
  return (
    <>
      <section aria-labelledby="titulo-versoes-salvas">
        <h3 id="titulo-versoes-salvas" className="versoes-titulo">
          Versões salvas
        </h3>
        <ol className="versoes-lista">
          {lista.map((v, i) => (
            <Item
              key={v.id}
              id={v.id}
              frase={v.frase}
              detalhe={quando(v.quando)}
              selo={i === 0 ? "Última" : undefined}
              local={!v.enviada}
              projetoId={projetoId}
              parado={parado}
              // A última só tem para onde voltar se algo mudou depois dela.
              acao={i > 0 || mudou ? { rotulo: "Voltar para esta", aviso: `Os arquivos do projeto ficam como estavam nesta versão.${mudou ? " O que não está salvo vai para Guardados." : ""} Nenhuma versão é apagada.`, fazer: () => onVoltar(v) } : undefined}
            />
          ))}
        </ol>
        {e.versoes.length > 20 && (
          <button type="button" className="ligacao" onClick={() => setTodas(!todas)}>
            {todas ? "Mostrar menos" : "Ver as mais antigas"}
          </button>
        )}
      </section>
      {e.guardados.length > 0 && (
        <section aria-labelledby="titulo-guardados">
          <h3 id="titulo-guardados" className="versoes-titulo">
            <Archive size={17} aria-hidden="true" /> Guardados
          </h3>
          <p className="guia-nota">O que estava sem salvar quando você voltou. Fica só neste computador.</p>
          <ol className="versoes-lista guardados">
            {e.guardados.map((g) => (
              <Item
                key={g.id}
                id={g.id}
                frase={g.frase}
                detalhe={quando(g.quando)}
                projetoId={projetoId}
                parado={parado}
                acao={{ rotulo: "Trazer de volta", aviso: `Os arquivos voltam como estavam aqui, ainda sem salvar.${mudou ? " O que está sem salvar agora também é guardado." : ""}`, fazer: () => onTrazer(g.id) }}
              />
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

function Item({ id, frase, detalhe, selo, local, projetoId, parado, acao }: { id: string; frase: string; detalhe: string; selo?: string; local?: boolean; projetoId: string; parado: boolean; acao?: { rotulo: string; aviso: string; fazer: () => Promise<unknown> } }) {
  const [aberto, setAberto] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);
  const fechar = () => {
    setConfirmando(false);
    requestAnimationFrame(() => botao.current?.focus());
  };
  return (
    <li className={local === undefined ? undefined : local ? "local" : "enviada"}>
      <div className="versao-frase">
        <b>{frase}</b>
        <span className="versao-quando">
          {selo && <em>{selo}</em>}
          {detalhe}
          {local !== undefined && (local ? <span>Só neste computador</span> : <span className="no-github"><CloudUpload size={13} aria-hidden="true" /> No GitHub</span>)}
        </span>
      </div>
      <div className="versao-acoes">
        <button type="button" className="botao" aria-expanded={aberto} aria-label={`Ver o que mudou: ${frase}`} onClick={() => setAberto(!aberto)}>
          O que mudou <ChevronDown size={15} aria-hidden="true" />
        </button>
        {acao && !confirmando && (
          <button ref={botao} type="button" className="botao" disabled={parado} aria-label={`${acao.rotulo}: ${frase}`} onClick={() => setConfirmando(true)}>
            <RotateCcw size={15} aria-hidden="true" /> {acao.rotulo}
          </button>
        )}
      </div>
      {acao && confirmando && (
        <div className="versao-confirma" role="group" aria-label={`Confirmar: ${acao.rotulo}`} onKeyDown={(ev) => ev.key === "Escape" && (ev.stopPropagation(), fechar())}>
          <p>{acao.aviso}</p>
          <div className="versoes-botoes">
            <button type="button" className="botao claro" autoFocus disabled={parado} onClick={() => void acao.fazer().then(() => setConfirmando(false))}>
              {acao.rotulo}
            </button>
            <button type="button" className="botao" onClick={fechar}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {aberto && <Mudancas projetoId={projetoId} id={id} />}
    </li>
  );
}

function Mudancas({ projetoId, id }: { projetoId: string; id: string }) {
  const [r, setR] = useState<{ arquivos: TrechoMudado[]; total: number } | string>();
  useEffect(() => {
    let vivo = true;
    void api<{ arquivos: TrechoMudado[]; total: number }>("GET", `/projetos/${projetoId}/versoes/${id}/mudancas`).then((x) => vivo && setR(x.ok ? x.dados : x.erro));
    return () => void (vivo = false);
  }, [projetoId, id]);
  if (!r) return <p className="guia-nota versao-mudancas" role="status">Lendo a versão</p>;
  if (typeof r === "string") return <p className="guia-nota versao-mudancas" role="alert">{r}</p>;
  return (
    <div className="versao-mudancas">
      {r.arquivos.map((a) => (
        <details key={a.caminho} open={r.arquivos.length === 1}>
          <summary>
            <span className={`como ${a.como}`}>{ROTULO[a.como]}</span>
            <span className="caminho">{a.caminho}</span>
          </summary>
          {a.linhas.length ? (
            <pre tabIndex={0} aria-label={`Linhas mudadas em ${a.caminho}`}>
              {a.linhas.map((l, i) =>
                l === "@" ? (
                  i > 0 && <hr key={i} />
                ) : (
                  <span key={i} className={l[0] === "+" ? "entrou" : l[0] === "-" ? "saiu" : undefined}>
                    <i>{l[0]}</i>
                    {l.slice(1)}
                    {"\n"}
                  </span>
                ),
              )}
            </pre>
          ) : (
            <p className="guia-nota">Este arquivo não tem texto para mostrar.</p>
          )}
          {a.cortado && <p className="guia-nota">A mudança é maior que isto. Aqui está o começo.</p>}
        </details>
      ))}
      {!r.total && <p className="guia-nota">Nenhum arquivo mudou nesta versão.</p>}
      {r.total > r.arquivos.length && <p className="guia-nota">Mais {r.total - r.arquivos.length} arquivos mudaram.</p>}
    </div>
  );
}
