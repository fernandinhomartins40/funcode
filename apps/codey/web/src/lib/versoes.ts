// As versões de um projeto e a conta do GitHub, como o servidor local as vê. Aqui só se mostra e se pede.
import { useCallback, useEffect, useRef, useState } from "react";
import type { EstadoConta, EstadoVersoes } from "../../../src/versoes/tipos";
import { api, mostrarErro } from "@/lib/socket";

/** Relê ao abrir, ao voltar para a janela, quando a IA para e de tempos em tempos: o aluno também mexe por fora. */
export function useVersoes(projetoId: string, ocupado: boolean) {
  const [estado, setEstado] = useState<EstadoVersoes>();
  const [erro, setErro] = useState("");
  const vez = useRef(0);
  const ultima = useRef<Promise<void>>(undefined);
  const atualizar = useCallback((): Promise<void> => {
    const minha = ++vez.current;
    const ler = async (): Promise<void> => {
      const r = await api<EstadoVersoes>("GET", `/projetos/${projetoId}/versoes`);
      if (minha !== vez.current) return ultima.current; // já há uma leitura mais nova: espera por ela
      if (r.ok) setEstado(r.dados);
      setErro(r.ok ? "" : r.erro);
    };
    return (ultima.current = ler());
  }, [projetoId]);
  useEffect(() => {
    void atualizar();
    if (ocupado) return;
    let relogio: ReturnType<typeof setTimeout>;
    const rodar = () => (relogio = setTimeout(() => void (document.hidden ? Promise.resolve() : atualizar()).then(rodar), 5000));
    rodar();
    const foco = () => void atualizar();
    window.addEventListener("focus", foco);
    return () => {
      clearTimeout(relogio);
      window.removeEventListener("focus", foco);
    };
  }, [atualizar, ocupado]);
  return { estado, erro, atualizar };
}

export function useGithub() {
  const [conta, setConta] = useState<EstadoConta>();
  const receber = async (metodo: "GET" | "POST", acao = "") => {
    const r = await api<EstadoConta>(metodo, `/github${acao}`, metodo === "POST" ? {} : undefined);
    if (r.ok) setConta(r.dados);
    else if (metodo === "POST") mostrarErro(r.erro);
  };
  useEffect(() => void receber("GET"), []);
  const esperando = conta?.fase === "codigo" || conta?.fase === "pedindo";
  useEffect(() => {
    if (!esperando) return;
    const t = setInterval(() => void receber("GET"), 1500);
    return () => clearInterval(t);
  }, [esperando]);
  // O aluno foi ao GitHub dar o acesso e voltou: confere sozinho.
  const semAcesso = conta?.fase === "dentro" && conta.autorizado === false;
  useEffect(() => {
    if (!semAcesso) return;
    const foco = () => void receber("POST", "/conferir");
    window.addEventListener("focus", foco);
    return () => window.removeEventListener("focus", foco);
  }, [semAcesso]);
  return { conta, pedir: (acao: "entrar" | "cancelar" | "sair" | "conferir") => receber("POST", `/${acao}`) };
}
export type Github = ReturnType<typeof useGithub>;

/** Traz para a parte visível rolando só a vista do projeto: o `scrollIntoView` do navegador moveria a tela inteira. */
export function mostrar(el: HTMLElement | null): void {
  const vista = el?.closest<HTMLElement>(".vista");
  if (!el || !vista) return;
  const [a, v] = [el.getBoundingClientRect(), vista.getBoundingClientRect()];
  const topo = v.top + Number.parseFloat(getComputedStyle(vista).paddingTop);
  if (a.top < topo) vista.scrollTop += a.top - topo;
  else if (a.bottom > v.bottom - 12) vista.scrollTop += Math.min(a.bottom - v.bottom + 12, a.top - topo);
}

const dia = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" });
const hora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
/** "Hoje, 14:32", "Ontem, 09:10" ou "3 de mai., 18:00". */
export function quando(ms: number, agora = Date.now()): string {
  const zero = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dias = Math.round((zero(new Date(agora)) - zero(new Date(ms))) / 86_400_000);
  return `${dias === 0 ? "Hoje" : dias === 1 ? "Ontem" : dia.format(ms)}, ${hora.format(ms)}`;
}
export const quantos = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
