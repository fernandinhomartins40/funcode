import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Monitor, RotateCw, Smartphone, TriangleAlert, X } from "lucide-react";
import programando from "@/img/programando.webp";
import type { EstadoOficina } from "../../../src/ensino/tipos";
import { explicarErro, lerMensagemDaPrevia, type ErroDaPrevia } from "../../../src/ensino/erros-da-previa";

const CELULAR = { w: 390, h: 760 };
/** Em "computador" a página é montada com pelo menos esta largura e reduzida para caber. */
const LARGURA_DE_COMPUTADOR = 1024;
export type Tamanho = "computador" | "celular";

// Sem escolha guardada, janela estreita começa em Celular: a versão de computador ficaria minúscula.
const tamanhoGuardado = (): Tamanho => ((localStorage.getItem("previa") ?? (window.innerWidth < 700 ? "celular" : "computador")) === "celular" ? "celular" : "computador");

/**
 * O projeto rodando. O código dele não é confiável: vai num iframe em sandbox, de outra origem, e o que ele manda de
 * volta (só erros) é mostrado como texto.
 */
export function Previa({ dados, projeto, onPedir }: { dados: EstadoOficina; projeto: string; onPedir: (texto: string) => void }) {
  const [tamanho, setTamanho] = useState<Tamanho>(tamanhoGuardado);
  const [recarga, setRecarga] = useState(0);
  const [versao, setVersao] = useState(dados.versao);
  const [erros, setErros] = useState<ErroDaPrevia[]>([]);
  const palco = useRef<HTMLDivElement>(null);
  const moldura = useRef<HTMLIFrameElement>(null);
  const [area, setArea] = useState({ w: 0, h: 0 });

  // A IA grava vários arquivos em sequência: espera sossegar antes de recarregar.
  useEffect(() => {
    if (dados.versao === versao) return;
    const t = setTimeout(() => setVersao(dados.versao), 350);
    return () => clearTimeout(t);
  }, [dados.versao, versao]);
  const chave = `${versao}:${recarga}`;
  useEffect(() => setErros([]), [chave]);
  useLayoutEffect(() => {
    const el = palco.current;
    if (!el) return;
    const medir = () => setArea({ w: el.clientWidth, h: el.clientHeight });
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [dados.temPagina]);
  useEffect(() => {
    const ouvir = (e: MessageEvent) => {
      if (!moldura.current || e.source !== moldura.current.contentWindow) return;
      const m = lerMensagemDaPrevia(e.data);
      if (m) setErros((l) => (l.length >= 8 || l.some((x) => x.mensagem === m.mensagem && x.arquivo === m.arquivo && x.tipo === m.tipo) ? l : [...l, m]));
    };
    window.addEventListener("message", ouvir);
    return () => window.removeEventListener("message", ouvir);
  }, []);

  if (!dados.previa || !dados.temPagina)
    return (
      <section className="previa previa-vazia" aria-label="Prévia">
        <img src={programando} alt="" />
        <h2>{dados.motivo ? "A prévia não abre nesta pasta" : "Ainda não há uma página"}</h2>
        <p>{dados.motivo ?? "A prévia mostra o arquivo index.html do projeto. Peça a primeira página na conversa e ela aparece aqui."}</p>
        {!dados.motivo && (
          <button type="button" className="botao claro" onClick={() => onPedir("Crie o arquivo index.html com uma primeira página simples sobre [o seu assunto].")}>
            Levar um pedido para a conversa
          </button>
        )}
      </section>
    );

  const celular = tamanho === "celular";
  const w = celular ? CELULAR.w : Math.max(area.w, LARGURA_DE_COMPUTADOR);
  const escala = area.w ? Math.min(1, area.w / w, celular ? area.h / CELULAR.h : 1) : 1;
  const h = celular ? CELULAR.h : area.h / (escala || 1);
  const problemas = erros.filter((e) => e.tipo !== "aviso");
  const escolher = (t: Tamanho) => (setTamanho(t), localStorage.setItem("previa", t));
  return (
    <section className="previa" aria-label="Prévia">
      <div className="previa-barra">
        <div className="segmentos" role="group" aria-label="Tamanho da prévia">
          <button type="button" aria-pressed={!celular} onClick={() => escolher("computador")}>
            <Monitor size={15} aria-hidden="true" /> <span>Computador</span>
          </button>
          <button type="button" aria-pressed={celular} onClick={() => escolher("celular")}>
            <Smartphone size={15} aria-hidden="true" /> <span>Celular</span>
          </button>
        </div>
        <button type="button" className="redondo menor" aria-label="Recarregar a prévia" title="Recarregar" onClick={() => setRecarga((n) => n + 1)}>
          <RotateCw size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="previa-palco" ref={palco}>
        {area.w > 0 && (
          <div className={`previa-tela${celular ? " de-celular" : ""}`} style={{ width: w * escala, height: h * escala }}>
            <iframe key={chave} ref={moldura} title={`Prévia de ${projeto}`} src={dados.previa} sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" style={{ width: w, height: h, transform: `scale(${escala})` }} />
          </div>
        )}
      </div>
      {erros.length > 0 && (
        <div className="previa-erros" role="status">
          <header>
            <TriangleAlert size={16} aria-hidden="true" />
            <b>{problemas.length ? (problemas.length === 1 ? "O projeto deu um erro" : `O projeto deu ${problemas.length} erros`) : "Aviso do projeto"}</b>
            {problemas.length > 0 && (
              <button
                type="button"
                className="botao"
                onClick={() => onPedir(`A prévia mostrou este erro:\n${problemas.map((e) => `- ${[explicarErro(e).onde, e.mensagem || `arquivo não encontrado: ${e.arquivo}`].filter(Boolean).join(": ").replace(/\s+/g, " ")}`).join("\n")}\nExplique a causa em palavras simples e conserte.`)}
              >
                Pedir para consertar
              </button>
            )}
            <button type="button" className="redondo menor" aria-label="Fechar os erros" onClick={() => setErros([])}>
              <X size={15} aria-hidden="true" />
            </button>
          </header>
          <ul>
            {erros.map((e, i) => {
              const x = explicarErro(e);
              return (
                <li key={i}>
                  <p>{x.texto}</p>
                  {(x.onde || x.original) && <code>{[x.onde, x.original].filter(Boolean).join(" · ")}</code>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
