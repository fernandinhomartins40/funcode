// Primeiro uso: conta da IA, Git, pasta dos projetos e primeiro projeto. Cada falta vem com a solução e há sempre volta.
// O passo fica guardado no servidor: fechar no meio não perde nada. Git e pasta também aparecem em Ajustes.
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AvaliacaoPasta, Inicio as Situacao, PerfilResumo, ProjetoResumo, Provedor } from "../../../src/tipos";
import { IAS_DAS_BOAS_VINDAS, nomesDasIas, OFERTA } from "../../../src/ofertas";
import { Button } from "@/components/ui/button";
import logo from "@/img/logo-codey.webp";
import mascote from "@/img/boas-vindas.webp";
import { EstadoLogin, NavegadorPastas, type Login } from "@/components/Gestao";
import type { PrimeiroUso } from "@/lib/inicio";
import { api } from "@/lib/socket";
import { quemEhConta } from "@/lib/projetos";

const PAGINA_GIT = "https://git-scm.com/downloads/win";
const Texto = ({ children }: { children: ReactNode }) => <p className="m-0 text-[13px] text-fg-2">{children}</p>;
const Caixa = ({ children }: { children: ReactNode }) => <div className="flex flex-col gap-2 rounded-2xl border border-line px-4 py-3">{children}</div>;
const Alerta = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="m-0 text-[13px] text-err">
    {children}
  </p>
);
const Fora = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="underline" href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
);

// ---------- Git ----------

function Assinatura({ git, atualizar }: { git: Situacao["git"]; atualizar: PrimeiroUso["atualizar"] }) {
  const [nome, setNome] = useState(git.nome ?? "");
  const [email, setEmail] = useState(git.email ?? "");
  const [abrindo, setAbrindo] = useState(git.identidade === "falta");
  if (git.identidade === "git" || (git.identidade === "codey" && !abrindo))
    return (
      <Texto>
        As versões saem assinadas como {git.nome}, {git.email}.{" "}
        {git.identidade === "codey" && (
          <button type="button" className="border-0 bg-transparent p-0 text-accent underline" onClick={() => setAbrindo(true)}>
            Mudar
          </button>
        )}
      </Texto>
    );
  return (
    <form
      className="flex flex-col gap-2"
      aria-label="Assinatura das versões"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await atualizar("/inicio", { nome: nome.trim(), email: email.trim() })) setAbrindo(false);
      }}
    >
      <Texto>Falta dizer quem assina as versões. Use o mesmo e-mail da sua conta do GitHub. Vale só nos projetos do Codey.</Texto>
      <span className="flex flex-wrap gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-[13px]">
          <span className="rotulo">Seu nome</span>
          <input className="campo" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-[13px]">
          <span className="rotulo">Seu e-mail</span>
          <input className="campo" type="email" maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
      </span>
      <Button type="submit" className="self-start" disabled={!nome.trim() || !email.trim()}>
        Guardar
      </Button>
    </form>
  );
}

function Git({ inicio, atualizar }: { inicio: Situacao; atualizar: PrimeiroUso["atualizar"] }) {
  const [conferindo, setConferindo] = useState(false);
  const [conferido, setConferido] = useState(false);
  const git = inicio.git;
  async function conferir() {
    setConferindo(true);
    await atualizar("/inicio/git", {});
    setConferindo(false);
    setConferido(true);
  }
  return (
    <Caixa>
      {git.instalado ? (
        <>
          <p role="status" className="m-0 text-[13px] font-semibold text-done">
            Git instalado, versão {git.versao}.
          </p>
          <Assinatura git={git} atualizar={atualizar} />
        </>
      ) : (
        <>
          <p className="m-0 text-[13px] font-semibold">O Git não está instalado neste computador.</p>
          <ol className="m-0 flex list-decimal flex-col gap-1 pl-5 text-[13px] text-fg-2">
            <li>
              Abra a <Fora href={PAGINA_GIT}>página oficial de download do Git</Fora> e baixe o instalador para Windows, 64 bits.
            </li>
            <li>Abra o arquivo baixado e avance até o fim. As opções que já vêm marcadas servem.</li>
            <li>Volte aqui e toque em Conferir de novo.</li>
          </ol>
          <Button className="self-start" onClick={() => void conferir()} disabled={conferindo}>
            {conferindo ? "Conferindo" : "Conferir de novo"}
          </Button>
          {conferido && !conferindo && <Alerta>Ainda não achei o Git. Termine o instalador e confira de novo.</Alerta>}
          <Texto>Sem o Git você conversa e cria normalmente. Ficam de fora: salvar e voltar versões, enviar ao GitHub e as cópias separadas quando duas IAs trabalham juntas.</Texto>
        </>
      )}
    </Caixa>
  );
}

// ---------- Pasta dos projetos ----------

function Pasta({ inicio, rotulo, onUsada }: { inicio: Situacao; rotulo: string; onUsada: () => unknown }) {
  const [caminho, setCaminho] = useState(inicio.pasta.caminho);
  const [avaliacao, setAvaliacao] = useState<AvaliacaoPasta>(inicio.pasta);
  const [navegando, setNavegando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Avalia enquanto o aluno escolhe, sem criar nada.
  useEffect(() => {
    let velho = false;
    const t = setTimeout(async () => {
      const r = await api<AvaliacaoPasta>("POST", "/inicio/pasta", { caminho });
      if (velho) return;
      if (r.ok) setAvaliacao(r.dados);
      else setErro(r.erro);
    }, 400);
    return () => {
      velho = true;
      clearTimeout(t);
    };
  }, [caminho]);

  async function escolher() {
    const janela = window.painelApp?.escolherPasta; // a janela de pastas do Windows, no app
    if (!janela) return setNavegando(true);
    const c = await janela();
    if (c) setCaminho(c);
  }

  return (
    <form
      className="flex flex-col gap-2"
      aria-label="Pasta dos projetos"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await api("POST", "/inicio/pasta", { caminho, usar: true });
        if (!r.ok) return setErro(r.erro);
        setErro(null);
        await onUsada();
      }}
    >
      <label className="flex flex-col gap-1 text-[13px]">
        <span className="rotulo">Pasta dos projetos</span>
        <input
          className="campo font-mono text-[13px]"
          spellCheck={false}
          value={caminho}
          onChange={(e) => {
            setErro(null);
            setCaminho(e.target.value);
          }}
        />
      </label>
      {navegando ? (
        <NavegadorPastas
          inicial={avaliacao.existe ? avaliacao.caminho : ""}
          onUsar={(c) => {
            setCaminho(c);
            setNavegando(false);
          }}
          onFechar={() => setNavegando(false)}
        />
      ) : (
        <span className="flex flex-wrap gap-2">
          <Button type="submit" variant="solido" disabled={!avaliacao.ok}>
            {rotulo}
          </Button>
          <Button onClick={() => void escolher()}>Escolher outra</Button>
        </span>
      )}
      {!avaliacao.ok && avaliacao.erro && <Alerta>{avaliacao.erro}</Alerta>}
      {avaliacao.ok && (
        <Texto>
          {avaliacao.existe ? "A pasta já existe. Nada dentro dela é apagado nem movido." : "A pasta vai ser criada."}
          {avaliacao.livreGB !== undefined && ` ${avaliacao.livreGB.toLocaleString("pt-BR")} GB livres no disco.`}
        </Texto>
      )}
      {avaliacao.avisos.map((a) => (
        <p key={a} role="status" className="m-0 rounded-2xl bg-white/5 px-4 py-2 text-[13px]">
          {a}
        </p>
      ))}
      {erro && <Alerta>{erro}</Alerta>}
    </form>
  );
}

// ---------- Ajustes: refazer as checagens ----------

export function AjusteComputador({ primeiroUso }: { primeiroUso: PrimeiroUso }) {
  const { inicio, atualizar, erro } = primeiroUso;
  const [salva, setSalva] = useState(false);
  useEffect(() => {
    void atualizar("/inicio/git", {}); // confere de novo ao abrir
  }, [atualizar]);
  if (!inicio) return <p className="nota mt-6">{erro ?? "Carregando."}</p>;
  return (
    <section className="ajustes flex flex-col gap-4">
      <h2 className="m-0 text-[15px] font-semibold text-fg">Git, o histórico dos seus projetos</h2>
      <Git inicio={inicio} atualizar={atualizar} />
      <h2 className="m-0 text-[15px] font-semibold text-fg">Onde os projetos moram</h2>
      <Pasta inicio={inicio} rotulo="Usar esta pasta" onUsada={async () => (await atualizar(), setSalva(true))} />
      {salva && <Texto>Guardado. Os projetos novos nascem nesta pasta; os que já existem ficam onde estão.</Texto>}
      {erro && <Alerta>{erro}</Alerta>}
      <Button className="self-start" onClick={() => void atualizar("/inicio", { concluidas: false, passo: 0 })}>
        Ver as boas-vindas de novo
      </Button>
    </section>
  );
}

// ---------- Boas-vindas ----------

const TITULOS = ["Bem-vindo ao Codey", "Conecte a sua IA", "Git: o histórico do projeto", "Onde os projetos moram", "Seu primeiro projeto"];

export function Inicio({
  inicio,
  atualizar,
  perfis,
  login,
  onPronto,
}: {
  inicio: Situacao;
  atualizar: PrimeiroUso["atualizar"];
  perfis: PerfilResumo[];
  login: Login;
  onPronto: (projetoId?: string) => void;
}) {
  const [passo, setPasso] = useState(inicio.passo);
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titulo.current?.focus({ preventScroll: true }), [passo]);
  const ir = (n: number) => {
    setPasso(n);
    void atualizar("/inicio", { passo: n });
  };
  const sair = async () => {
    login.cancelar();
    if (await atualizar("/inicio", { concluidas: true })) onPronto();
  };

  const prontas = IAS_DAS_BOAS_VINDAS.filter((ia) => perfis.some((p) => p.provedor === ia && p.logado === true));

  return (
    <main className="relative min-h-0 flex-1 overflow-y-auto px-5 py-8">
      <div className="boas-vindas">
      <img src={mascote} alt="" />
      <div className="flex w-full max-w-[600px] flex-col gap-4">
        <img src={logo} alt="Codey" className="logo" width={180} height={54} />
        {passo > 0 && <p className="m-0 text-xs text-fg-3">Passo {passo} de 4</p>}
        <h1 ref={titulo} tabIndex={-1} className="titulo-passo m-0 outline-none">
          {TITULOS[passo]}
        </h1>

        {passo === 0 && (
          <>
            <Texto>Aqui você pede em português e uma IA cria o app ou o jogo no seu computador. Você lê, autoriza e confere.</Texto>
            <Texto>São quatro passos: a conta da IA, o Git, a pasta dos projetos e o primeiro projeto. Dá para fechar e continuar depois.</Texto>
            <span className="flex flex-wrap gap-2">
              <Button variant="solido" onClick={() => ir(1)}>
                Começar
              </Button>
              <Button onClick={() => void sair()}>Pular e ir para o painel</Button>
            </span>
          </>
        )}

        {passo === 1 && (
          <>
            <Texto>A IA usa a sua própria assinatura. Uma basta. Você entra pelo navegador, na página oficial.</Texto>
            {IAS_DAS_BOAS_VINDAS.map((ia: Provedor) => {
              const conta = perfis.find((p) => p.provedor === ia && p.logado === true);
              return (
                <Caixa key={ia}>
                  <span className="flex flex-wrap items-center gap-3">
                    <span className="min-w-0 flex-1">
                      <b className="text-[15px]">{OFERTA[ia].nome}</b>
                      <Texto>{conta ? `Conectada. ${quemEhConta(conta)}` : OFERTA[ia].assinatura}</Texto>
                    </span>
                    {conta ? (
                      <span className="text-[13px] font-semibold text-done">Pronto</span>
                    ) : (
                      <Button variant="solido" disabled={login.criando || !!login.aguardando} onClick={() => void login.entrarNaIa(ia)}>
                        Entrar com {OFERTA[ia].nome}
                      </Button>
                    )}
                  </span>
                </Caixa>
              );
            })}
            <EstadoLogin login={login} perfis={perfis} />
            <span className="flex flex-wrap gap-2">
              <Button onClick={() => ir(0)}>Voltar</Button>
              <Button variant={prontas.length ? "solido" : "contorno"} onClick={() => ir(2)}>
                {prontas.length ? "Continuar" : "Deixar para depois"}
              </Button>
            </span>
            {!prontas.length && <Texto>Sem uma IA conectada não dá para conversar nem criar. Dá para entrar depois em Ajustes, Contas.</Texto>}
          </>
        )}

        {passo === 2 && (
          <>
            <Texto>O Git guarda versões do seu projeto: você salva, e se algo quebrar, volta. É gratuito.</Texto>
            <Git inicio={inicio} atualizar={atualizar} />
            <span className="flex flex-wrap gap-2">
              <Button onClick={() => ir(1)}>Voltar</Button>
              <Button
                variant={inicio.git.instalado ? "solido" : "contorno"}
                onClick={() => {
                  void atualizar("/inicio", { gitAdiado: !inicio.git.instalado });
                  ir(3);
                }}
              >
                {inicio.git.instalado ? "Continuar" : "Deixar para depois"}
              </Button>
            </span>
          </>
        )}

        {passo === 3 && (
          <>
            <Texto>Cada projeto ganha uma pasta própria aqui dentro. Os arquivos ficam no seu computador.</Texto>
            <Pasta
              inicio={inicio}
              rotulo="Usar esta pasta"
              onUsada={async () => {
                await atualizar();
                ir(4);
              }}
            />
            <Button className="self-start" onClick={() => ir(2)}>
              Voltar
            </Button>
          </>
        )}

        {passo === 4 && <PrimeiroProjeto prontas={prontas} voltar={ir} sair={sair} onCriado={async (id) => (await atualizar("/inicio", { concluidas: true })) && onPronto(id)} />}
      </div>
      </div>
    </main>
  );
}

function PrimeiroProjeto({ prontas, voltar, sair, onCriado }: { prontas: Provedor[]; voltar: (passo: number) => void; sair: () => unknown; onCriado: (id: string) => unknown }) {
  const [nome, setNome] = useState("Minha página");
  const [ia, setIa] = useState<Provedor>();
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const escolhida = ia && prontas.includes(ia) ? ia : prontas[0];

  if (!escolhida)
    return (
      <>
        <Alerta>Falta conectar uma conta do {nomesDasIas()}. O projeto precisa dela.</Alerta>
        <span className="flex flex-wrap gap-2">
          <Button variant="solido" onClick={() => voltar(1)}>
            Conectar agora
          </Button>
          <Button onClick={() => voltar(3)}>Voltar</Button>
          <Button onClick={() => void sair()}>Ir para o painel</Button>
        </span>
      </>
    );

  return (
    <form
      className="flex flex-col gap-3"
      aria-label="Primeiro projeto"
      onSubmit={async (e) => {
        e.preventDefault();
        setCriando(true);
        setErro(null);
        const r = await api<ProjetoResumo>("POST", "/inicio/projeto", { nome: nome.trim(), provedor: escolhida });
        if (r.ok) await onCriado(r.dados.id);
        else setErro(r.erro);
        setCriando(false);
      }}
    >
      <label className="flex flex-col gap-1 text-[13px]">
        <span className="rotulo">Nome do projeto</span>
        <input className="campo" maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} />
      </label>
      {prontas.length > 1 && (
        <fieldset className="m-0 flex gap-4 border-0 p-0 text-[13px]">
          <legend className="rotulo p-0">IA do projeto</legend>
          {prontas.map((p) => (
            <label key={p} className="flex items-center gap-1.5">
              <input type="radio" name="ia" checked={p === escolhida} onChange={() => setIa(p)} />
              {OFERTA[p].nome}
            </label>
          ))}
        </fieldset>
      )}
      <Caixa>
        <p className="m-0 text-[13px] font-semibold">O primeiro pedido tem três partes</p>
        <Texto>O quê: uma página do meu time de vôlei. Para quem: quem quer entrar no time. Pronto quando: tem dia, horário, endereço e um botão que abre o WhatsApp.</Texto>
        <Texto>Escreva no campo de mensagem do projeto e leia o plano antes de começar. Antes de rodar um comando, a IA mostra Permitir ou Negar.</Texto>
      </Caixa>
      <span className="flex flex-wrap gap-2">
        <Button onClick={() => voltar(3)}>Voltar</Button>
        <Button type="submit" variant="solido" disabled={!nome.trim() || criando}>
          {criando ? "Criando" : "Criar e fazer o primeiro pedido"}
        </Button>
      </span>
      {erro && <Alerta>{erro}</Alerta>}
    </form>
  );
}
