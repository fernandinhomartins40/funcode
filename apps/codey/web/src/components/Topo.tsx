import { useEffect, useRef, useState, type ReactNode } from "react";
import { Ellipsis, Link2, Search, SlidersHorizontal, Volume2, VolumeX } from "lucide-react";
import logo from "@/img/logo-codey.webp";

export type Aba = "central" | "missoes" | "oficina" | "exercicios" | "projetos" | "contas";
const ABAS: [Aba, string][] = [
  ["central", "Início"],
  ["missoes", "Missões"],
  ["oficina", "Oficina"],
  ["exercicios", "Exercícios"],
  ["projetos", "Projetos"],
  ["contas", "Ajustes"],
];

/** Navegação em vidro: abas, aviso de conexão e o menu com o resto. */
export function Topo(p: {
  aba: Aba;
  onAba: (a: Aba) => void;
  conectado: boolean;
  semLogin: number; // contas sem login: selo na aba Contas
  voz: boolean;
  onVoz: () => void;
  onBusca: () => void;
  onPortal: () => void;
  onCodey: () => void; // ajustes de voz e da palavra de ativação
  escuta?: ReactNode; // microfone sempre à vista (privacidade); na Central quem mostra é a barra de comando
  guia?: boolean; // só nas telas que têm guia; sem a propriedade, o botão não aparece
  onGuia: (ligado: boolean) => void;
}) {
  const [menu, setMenu] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    // Com o menu aberto, Esc só fecha o menu (nunca nega um pedido junto), esteja o foco nele ou no botão.
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setMenu(false);
      botao.current?.focus();
    };
    const saiu = (e: FocusEvent) => {
      const el = e.target as Node;
      if (!caixa.current?.contains(el) && !botao.current?.contains(el)) setMenu(false);
    };
    window.addEventListener("keydown", tecla, true);
    document.addEventListener("focusin", saiu);
    return () => {
      window.removeEventListener("keydown", tecla, true);
      document.removeEventListener("focusin", saiu);
    };
  }, [menu]);
  return (
    <header className="topo">
      <button type="button" className="marca" onClick={() => p.onAba("central")} aria-label="Codey, ir para o Início">
        <img src={logo} alt="" width={108} height={32} />
      </button>
      <nav className="abas vidro" aria-label="Telas">
        {ABAS.map(([id, nome]) => (
          <button key={id} type="button" aria-current={p.aba === id ? "page" : undefined} onClick={() => p.onAba(id)}>
            {nome}
            {id === "contas" && p.semLogin > 0 && <span className="aviso-aba" aria-label={`${p.semLogin} sem login`} />}
          </button>
        ))}
      </nav>
      {p.escuta && <div className="escuta">{p.escuta}</div>}
      <div className="conexao">
        {!p.conectado && (
          <span className="gasto vidro" role="status">
            <span className="ponto fora" aria-hidden="true" />
            Sem conexão
          </span>
        )}
      </div>
      {p.guia !== undefined && (
        <div className="nivel vidro" role="group" aria-label="Nível de ajuda">
          <button type="button" aria-pressed={p.guia} onClick={() => p.onGuia(true)}>
            Com guia
          </button>
          <button type="button" aria-pressed={!p.guia} onClick={() => p.onGuia(false)}>
            Sem guia
          </button>
        </div>
      )}
      <button type="button" className="redondo menor vidro" ref={botao} aria-label="Mais opções" aria-expanded={menu} onClick={() => setMenu(!menu)}>
        <Ellipsis size={18} aria-hidden="true" />
      </button>
      {menu && <div className="fixed inset-0 z-30" aria-hidden="true" onClick={() => setMenu(false)} />}
      {menu && (
        <div
          className="menu-topo"
          ref={caixa}
          onClick={() => setMenu(false)}
        >
          <div className="so-celular">
            {ABAS.map(([id, nome]) => (
              <button key={id} type="button" aria-current={p.aba === id ? "page" : undefined} onClick={() => p.onAba(id)}>
                {nome}
              </button>
            ))}
            <hr />
          </div>
          <button type="button" onClick={p.onBusca}>
            <Search size={16} aria-hidden="true" /> Buscar projeto <span className="kbd ml-auto max-md:hidden">Ctrl K</span>
          </button>
          <button type="button" onClick={p.onPortal}>
            <Link2 size={16} aria-hidden="true" /> Ligação com o portal
          </button>
          <button type="button" onClick={p.onCodey}>
            <SlidersHorizontal size={16} aria-hidden="true" /> Ajustes de voz
          </button>
          <button type="button" aria-pressed={p.voz} onClick={p.onVoz}>
            {p.voz ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />} {p.voz ? "Desligar avisos falados" : "Ligar avisos falados"}
          </button>
        </div>
      )}
    </header>
  );
}
