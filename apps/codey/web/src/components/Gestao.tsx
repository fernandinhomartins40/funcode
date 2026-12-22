import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { EstadoLoginIa, ListaPastas, NovoPerfil, PerfilResumo, Provedor } from "../../../src/tipos";
import { IAS_DAS_BOAS_VINDAS } from "../../../src/ofertas";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/socket";
import { CONTA_PADRAO, GRUPO_CONTA, PASTA_PADRAO } from "@/lib/projetos";

declare global {
  interface Window {
    painelApp?: { escolherPasta?: () => Promise<string | null | undefined> }; // preload do Electron
  }
}

const Erro = ({ texto }: { texto: string | null }) =>
  texto ? (
    <p role="alert" className="m-0 text-[13px] text-err">
      {texto}
    </p>
  ) : null;

// ---------- Login das contas ----------

const ANDANDO = ["abrindo", "esperando", "conferindo"];

/**
 * Login de uma conta. Claude e ChatGPT acontecem na própria tela: o servidor diz o link, o fim e o erro (GET /api/login).
 * O Antigravity abre uma janela e termina no evento "perfis" ou "login".
 */
export function useLogin(perfis: PerfilResumo[], recarregar: () => Promise<void>) {
  const [aguardando, setAguardando] = useState<string | null>(null);
  const [conectada, setConectada] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [detalhe, setDetalhe] = useState<EstadoLoginIa | null>(null);
  const [fim, setFim] = useState<string | null>(null); // conta cuja janela de login terminou (evento "login")
  const [criando, setCriando] = useState(false);

  // A tela foi reaberta no meio de um login: volta a acompanhar.
  useEffect(() => {
    void api<{ login: EstadoLoginIa | null }>("GET", "/login").then((r) => {
      const l = r.ok ? r.dados.login : null;
      if (l && ANDANDO.includes(l.status)) setAguardando(l.perfil);
    });
  }, []);

  useEffect(() => {
    if (!aguardando) return;
    let parado = false;
    const olhar = async () => {
      const r = await api<{ login: EstadoLoginIa | null }>("GET", "/login");
      const l = r.ok ? r.dados.login : null;
      if (parado || !l || l.perfil !== aguardando) return;
      setDetalhe(l);
      if (l.status === "feito") {
        await recarregar();
        setConectada(l.perfil);
        setAviso(l.aviso ?? null);
        setAguardando(null);
      } else if (l.status === "erro") {
        setErro(l.erro ?? "O login não terminou. Tente de novo.");
        setAguardando(null);
      }
    };
    void olhar();
    const t = setInterval(() => void olhar(), 1000);
    return () => {
      parado = true;
      clearInterval(t);
    };
    // recarregar muda a cada desenho: o que importa é quem se espera
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aguardando]);

  useEffect(() => {
    if (!aguardando) return;
    const conta = perfis.find((p) => p.id === aguardando);
    if (conta?.provedor !== "antigravity") return;
    if (conta.logado) {
      setConectada(aguardando);
      setAguardando(null);
    } else if (fim === aguardando) {
      // Sem arquivo de login (Antigravity) o fim da janela é tudo o que se sabe.
      if (conta.logado === null) setConectada(aguardando);
      else setErro(`O login de ${conta.nome} não terminou. Tente de novo.`);
      setAguardando(null);
    }
  }, [aguardando, fim, perfis]);

  // O recado de sucesso não fica na tela para sempre.
  useEffect(() => {
    if (!conectada || aviso) return;
    const t = setTimeout(() => setConectada(null), 10_000);
    return () => clearTimeout(t);
  }, [conectada, aviso]);

  async function entrar(id: string) {
    setErro(null);
    setAviso(null);
    setConectada(null);
    setDetalhe(null);
    setFim(null);
    setAguardando(null);
    const r = await api("POST", `/perfis/${id}/login`, {});
    if (r.ok) setAguardando(id);
    else setErro(r.erro);
  }

  /** Cria a conta e já abre o login: uma conta sem login não serve para nada. */
  async function criarEEntrar(novo: NovoPerfil) {
    setErro(null);
    const r = await api<PerfilResumo>("POST", "/perfis", novo);
    if (!r.ok) return setErro(r.erro), false;
    await recarregar();
    await entrar(r.dados.id);
    return true;
  }

  /** Entrar numa IA: a conta dela que está sem login; se não houver, cria uma. */
  async function entrarNaIa(provedor: Provedor) {
    if (criando) return;
    setCriando(true); // dois toques seguidos não criam duas contas
    const sem = perfis.find((p) => p.provedor === provedor && p.logado !== true);
    await (sem ? entrar(sem.id) : criarEEntrar({ nome: CONTA_PADRAO[provedor], provedor }));
    setCriando(false);
  }

  function cancelar() {
    if (aguardando) void api("POST", `/perfis/${aguardando}/login/cancelar`, {}); // fecha o programa (ou a janela) do login
    setAguardando(null);
    setDetalhe(null);
  }

  return { aguardando, conectada, erro, aviso, detalhe, criando, entrar, entrarNaIa, criarEEntrar, cancelar, aoFim: setFim };
}
export type Login = ReturnType<typeof useLogin>;

/** O meio do login de Claude e ChatGPT: navegador, link para copiar e, no Claude, o código que a página mostra. */
function LoginNaTela({ login, nome }: { login: Login; nome: string }) {
  const [codigo, setCodigo] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const d = login.detalhe!;
  if (d.status === "conferindo") return <span className="text-fg-2">Conferindo a conta.</span>;
  if (!d.url) return <span className="text-fg-2">Abrindo o programa de login.</span>;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(d.url!);
      setCopiado(true);
    } catch {
      setFalha("Não deu para copiar. Selecione o link e use Ctrl C.");
    }
  }

  return (
    <>
      <span className="text-fg-2">
        O navegador abre a página oficial. Entre com a conta que deve ficar em {nome}. O Codey não vê a sua senha.
      </span>
      <span className="text-fg-2">Se o navegador não abriu, ou está em outra conta, abra o link numa janela anônima:</span>
      <span className="flex flex-wrap items-center gap-2">
        <input className="campo min-w-0 flex-1 font-mono text-xs" aria-label="Link de login" readOnly value={d.url} onFocus={(e) => e.target.select()} />
        <Button onClick={() => void copiar()}>{copiado ? "Copiado" : "Copiar link"}</Button>
        <a className="underline" href={d.url} target="_blank" rel="noreferrer">
          Abrir no navegador
        </a>
      </span>
      {d.pedeCodigo && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await api("POST", "/login/codigo", { codigo });
            setFalha(r.ok ? null : r.erro);
            if (r.ok) setCodigo("");
          }}
        >
          <label className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-fg-2">Se a página mostrar um código, cole aqui</span>
            <input className="campo font-mono text-[13px]" autoComplete="off" spellCheck={false} value={codigo} onChange={(e) => setCodigo(e.target.value)} />
          </label>
          <Button type="submit" disabled={!codigo.trim()}>
            Enviar código
          </Button>
        </form>
      )}
      <Erro texto={falha} />
    </>
  );
}

/** Espera do login, sucesso ou erro. Nada quando não há login em andamento. */
export function EstadoLogin({ login, perfis }: { login: Login; perfis: PerfilResumo[] }) {
  const nome = (id: string) => perfis.find((p) => p.id === id)?.nome ?? id;
  const naTela = login.aguardando && login.detalhe?.perfil === login.aguardando;
  if (login.aguardando)
    return (
      <>
        <div role="status" className="flex flex-col gap-2 rounded-3xl bg-accent-bg px-4 py-3 text-[13px]">
          <span className="flex items-center gap-2 font-semibold text-accent">
            <span className="dot s-trabalhando mt-0" aria-hidden="true" />
            Aguardando o login de {nome(login.aguardando)}…
          </span>
          {naTela ? (
            <LoginNaTela login={login} nome={nome(login.aguardando)} />
          ) : (
            <span className="text-fg-2">Se uma janela de login abrir, entre com a conta que deve ficar em {nome(login.aguardando)}.</span>
          )}
          <span className="flex gap-2">
            <Button onClick={() => login.entrar(login.aguardando!)}>Começar de novo</Button>
            <Button onClick={login.cancelar}>Cancelar</Button>
          </span>
        </div>
        {/* Erro de outra ação (ex.: criar outra conta) não some atrás da espera. */}
        <Erro texto={login.erro} />
      </>
    );
  if (login.conectada && perfis.find((p) => p.id === login.conectada)?.logado === null)
    return (
      <p role="status" className="m-0 text-[13px] text-fg-2">
        A janela de login de {nome(login.conectada)} fechou. O login é confirmado na primeira mensagem.
      </p>
    );
  if (login.conectada)
    return (
      <div role="status" className="flex flex-col gap-1">
        <p className="m-0 flex items-center gap-2 text-[13px] font-semibold text-done">
          <span className="dot s-pronto mt-0" aria-hidden="true" />
          Conta {nome(login.conectada)} conectada.
        </p>
        {login.aviso && <p className="m-0 text-[13px] text-fg-2">{login.aviso}</p>}
      </div>
    );
  return <Erro texto={login.erro} />;
}

// ---------- Conta nova ----------

export function FormNovaConta({ login, provedor, onFechar }: { login: Login; provedor: Provedor; onFechar: () => void }) {
  const [nome, setNome] = useState("");
  const [pasta, setPasta] = useState("");
  return (
    <form
      className="flex max-w-[480px] flex-col gap-2.5"
      aria-label={`Nova conta ${GRUPO_CONTA[provedor]}`}
      onSubmit={async (e) => {
        e.preventDefault();
        if (await login.criarEEntrar({ nome: nome.trim(), provedor, ...(pasta.trim() ? { pasta: pasta.trim() } : {}) })) onFechar();
      }}
    >
      <label className="flex flex-col gap-1 text-[13px]">
        <span className="rotulo">Nome da conta</span>
        <input className="campo" placeholder="Pessoal, Empresa, Cliente" autoFocus value={nome} onChange={(e) => setNome(e.target.value)} />
      </label>
      <details className="text-[13px] text-fg-2">
        <summary className="cursor-pointer">Avançado</summary>
        <label className="mt-2 flex flex-col gap-1">
          <span className="rotulo">Pasta da conta</span>
          <input className="campo font-mono text-[13px]" placeholder={`Padrão: ${PASTA_PADRAO[provedor]}`} value={pasta} onChange={(e) => setPasta(e.target.value)} />
        </label>
      </details>
      <span className="flex gap-2">
        <Button type="submit" variant={login.aguardando ? "contorno" : "solido"} disabled={!nome.trim()}>
          Criar e entrar
        </Button>
        <Button onClick={onFechar}>Cancelar</Button>
      </span>
    </form>
  );
}

// ---------- Pastas ----------

/** Navegador de pastas pelo servidor (GET /api/pastas). Setas movem, Enter entra, Backspace sobe. */
export function NavegadorPastas({ inicial, onUsar, onFechar }: { inicial: string; onUsar: (c: string) => void; onFechar: () => void }) {
  const [lista, setLista] = useState<ListaPastas | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const grupo = useRef<HTMLDivElement>(null);

  async function abrir(caminho: string, focar = true) {
    const r = await api<ListaPastas>("GET", `/pastas?caminho=${encodeURIComponent(caminho)}`);
    if (!r.ok) {
      if (caminho && !lista) return abrir("", focar); // pasta digitada não existe: começa pelas unidades
      return setErro(r.erro);
    }
    setErro(null);
    setLista(r.dados);
    if (focar) setTimeout(() => (grupo.current?.querySelector<HTMLButtonElement>("[data-item]") ?? grupo.current?.querySelector<HTMLButtonElement>("[data-usar]"))?.focus());
  }

  useEffect(() => {
    void abrir(inicial.trim());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const juntar = (base: string, nome: string) => (/[\\/]$/.test(base) ? base + nome : `${base}\\${nome}`);
  const subir = () => lista?.caminho && abrir(lista.pai ?? "");
  const itens = lista ? (lista.caminho ? lista.pastas.map((n) => ({ nome: n, caminho: juntar(lista.caminho, n) })) : (lista.unidades ?? []).map((u) => ({ nome: u, caminho: u }))) : [];

  function onKeyDown(e: KeyboardEvent) {
    const botoes = [...(caixa.current?.querySelectorAll<HTMLButtonElement>("[data-item]") ?? [])];
    const i = botoes.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      botoes[Math.max(0, Math.min(botoes.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]?.focus();
    } else if (e.key === "Backspace") {
      e.preventDefault();
      void subir();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onFechar();
    }
  }

  return (
    <div ref={grupo} role="group" aria-label="Escolher pasta" className="mt-1.5 rounded-xl border border-line" onKeyDown={onKeyDown}>
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <Button className="px-2 py-1 text-xs" disabled={!lista?.caminho} onClick={subir} title="Subir um nível (Backspace)">
          ↑ Subir
        </Button>
        {/* rtl: o fim do caminho é o que importa; o corte vai para o começo */}
        <span dir="rtl" className="min-w-0 flex-1 truncate text-left font-mono text-xs text-fg-2" title={lista?.caminho}>
          <bdi>{lista?.caminho || "Unidades"}</bdi>
        </span>
      </div>
      <div ref={caixa} className="max-h-64 overflow-y-auto py-1" aria-label="Pastas">
        {!lista && !erro && <p className="dica m-0 px-3 py-2">Carregando.</p>}
        {lista && itens.length === 0 && <p className="dica m-0 px-3 py-2">Nenhuma subpasta.</p>}
        {itens.map((it) => (
          <button
            key={it.caminho}
            type="button"
            data-item
            className="flex w-full items-center gap-2 border-0 bg-transparent px-3 py-1.5 text-left text-[13px] hover:bg-raised focus-visible:bg-raised"
            onClick={() => abrir(it.caminho)}
          >
            <span aria-hidden="true" className="text-fg-3">
              ▸
            </span>
            <span className="truncate">{it.nome}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-3 py-2">
        <Erro texto={erro} />
        <span className="flex-1" />
        <Button onClick={onFechar}>Cancelar</Button>
        <Button data-usar variant="solido" disabled={!lista?.caminho} onClick={() => lista && onUsar(lista.caminho)}>
          Usar esta pasta
        </Button>
      </div>
    </div>
  );
}

// ---------- Sem projeto ----------

/** Já passou pelas boas-vindas e não tem projeto: o que dá para fazer. */
export function SemProjetos({ perfis, onNovoProjeto, onContas }: { perfis: PerfilResumo[]; onNovoProjeto: () => void; onContas: () => void }) {
  const logada = perfis.some((p) => IAS_DAS_BOAS_VINDAS.includes(p.provedor) ? p.logado !== false : p.logado === true);
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-6">
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-3">
        <h1 className="m-0 text-[22px] leading-tight font-semibold tracking-[-0.02em]">Nenhum projeto ainda</h1>
        {!logada && <p className="m-0 text-[13px] text-fg-2">Falta conectar uma IA. Sem ela não dá para conversar nem criar.</p>}
        <span className="flex flex-wrap gap-2">
          {!logada && (
            <Button variant="solido" onClick={onContas}>
              Conectar uma IA
            </Button>
          )}
          <Button variant={logada ? "solido" : "contorno"} onClick={onNovoProjeto}>
            + Novo projeto
          </Button>
        </span>
        <h2 className="m-0 mt-3 text-[15px] font-semibold">Como funciona</h2>
        <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-[13px] text-fg-2">
          <li>Um projeto pode ter uma equipe, em Incluir uma IA. Use @claude ou @codex para falar com uma só.</li>
          <li>Mensagem sem @ vira um plano. Nada começa antes do seu ok.</li>
          <li>Antes de rodar um comando, a IA mostra Permitir ou Negar.</li>
          <li>Limite da conta: um aviso mostra as saídas. O Codey nunca troca de conta sozinho.</li>
        </ul>
      </div>
    </div>
  );
}
