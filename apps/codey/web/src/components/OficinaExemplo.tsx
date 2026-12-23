import { useState } from "react";
import { FolderPlus } from "lucide-react";
import rosto from "@/img/rosto.webp";
import { Esfera } from "./Esfera";
import { Guia } from "./Guia";
import { JogoExemplo } from "./JogoExemplo";
import { Abas } from "./Abas";
import type { MissaoNaTela } from "@/lib/ensino";
import { anelDoGuia } from "../../../src/ensino/anel";
import { linhasDeAjustes, PAINEL_EXEMPLO, VALORES_EXEMPLO, type Valores } from "../../../src/ensino/exemplo";

type Ferramenta = "painel" | "codigo" | "historico";

/**
 * A Oficina com a missão de exemplo: guia, prévia, Painel, Código, Histórico e a coluna da conversa. Com guia e sem guia
 * é a mesma tela. Tudo vive na memória: nada é gravado em disco. A E2 liga o Painel e o Código aos arquivos do projeto.
 */
export function OficinaExemplo({ m, guia, onNovo, onProjetos, temProjetos }: { m: MissaoNaTela; guia: boolean; onNovo: () => void; onProjetos: () => void; temProjetos: boolean }) {
  const [aba, setAba] = useState<Ferramenta>("painel");
  const [valores, setValores] = useState<Valores>(VALORES_EXEMPLO);
  const [mudou, setMudou] = useState<keyof Valores>();
  const [historico, setHistorico] = useState<{ chave: string; texto: string }[]>([]);
  const anotar = (chave: string, texto: string) => setHistorico((h) => [...h.filter((x, i) => !(i === h.length - 1 && x.chave === chave)), { chave, texto }].slice(-20));
  const mudar = (chave: keyof Valores, rotulo: string, valor: string | number) => {
    setValores((v) => ({ ...v, [chave]: valor }));
    setMudou(chave);
    anotar(chave, `Você mudou ${rotulo} para ${valor}.`);
  };
  return (
    <main className="oficina">
      <h1 className="sr-only">Oficina: missão de exemplo</h1>
      <div className="oficina-guia">
        <Esfera anel={anelDoGuia(guia, m.missao, m.passo, m.feitos)} rotulo={guia ? `Codey. Passo ${m.passo + 1} de ${m.missao.passos.length} da missão` : "Codey, sem guia"} />
        {guia ? (
          <Guia m={m} />
        ) : (
          <div className="guia-desligado">
            <h2>Sem guia</h2>
            <p>Mexa no que quiser. Ligue o guia lá em cima para ver os passos.</p>
          </div>
        )}
      </div>

      <div className="oficina-palco">
        <JogoExemplo valores={valores} onJogar={() => anotar("jogar", "Você jogou.")} />
        <Abas
          nome="Ferramentas do projeto"
          aba={aba}
          onAba={setAba}
          opcoes={[
            ["painel", "Painel"],
            ["codigo", "Código"],
            ["historico", "Histórico"],
          ]}
        >
          {aba === "painel" && (
            <div className="painel-controles">
              {PAINEL_EXEMPLO.controles.map((c) => {
                const chave = c.chave as keyof Valores;
                return (
                  <label key={c.chave} className="controle">
                    <span>
                      {c.rotulo} <output>{valores[chave]}</output>
                    </span>
                    {c.tipo === "numero" ? (
                      <input type="range" min={c.minimo} max={c.maximo} step={c.passo} value={valores[chave]} aria-describedby={`sobre-${c.chave}`} onChange={(e) => mudar(chave, c.rotulo, Number(e.target.value))} />
                    ) : (
                      <input type="color" value={String(valores[chave])} aria-describedby={`sobre-${c.chave}`} onChange={(e) => mudar(chave, c.rotulo, e.target.value)} />
                    )}
                    <small id={`sobre-${c.chave}`}>{c.explicacao}</small>
                  </label>
                );
              })}
              <button type="button" className="ligacao" onClick={() => (setValores(VALORES_EXEMPLO), setMudou(undefined), anotar("voltar", "Você voltou aos valores do começo."))}>
                Voltar aos valores do começo
              </button>
            </div>
          )}
          {aba === "codigo" && (
            <figure className="codigo-exemplo">
              <figcaption>ajustes.js. O Painel escreve aqui: mexa num controle e a linha marcada muda.</figcaption>
              <pre>
                {linhasDeAjustes(valores).map((l, i) => (
                  <span key={l.chave} className={l.chave === mudou ? "mudou" : undefined}>
                    <i aria-hidden="true">{i + 1}</i>
                    <code>{l.texto}</code>
                    {l.chave === mudou && <em>mudou</em>}
                  </span>
                ))}
              </pre>
            </figure>
          )}
          {aba === "historico" && (
            <div className="historico">
              {historico.length ? (
                <ol>
                  {[...historico].reverse().map((h, i) => (
                    <li key={historico.length - i}>{h.texto}</li>
                  ))}
                </ol>
              ) : (
                <p>Nada ainda. Jogue ou mexa no Painel.</p>
              )}
              <p className="guia-nota">Só desta visita. Versões salvas no GitHub chegam depois.</p>
            </div>
          )}
        </Abas>
      </div>

      <aside className="oficina-conversa" aria-label="Conversa">
        <header>
          <img src={rosto} alt="" width={56} height={41} />
          <h2>Conversa</h2>
        </header>
        <p className="balao">Este é um exemplo para conhecer a Oficina. Ele não usa a sua conta de IA.</p>
        <p className="balao">No seu projeto, você pede aqui, lê o plano e decide o que a IA pode fazer.</p>
        <div className="acoes-vazio">
          <button type="button" className="botao" onClick={onNovo}>
            <FolderPlus size={16} aria-hidden="true" /> Novo projeto
          </button>
          {temProjetos && (
            <button type="button" className="botao" onClick={onProjetos}>
              Abrir um projeto
            </button>
          )}
        </div>
      </aside>
    </main>
  );
}
