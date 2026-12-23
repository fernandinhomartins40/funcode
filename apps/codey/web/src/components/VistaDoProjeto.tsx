import programando from "@/img/programando.webp";
import { NOME_PROVEDOR } from "@/lib/projetos";
import { frase } from "@/lib/conversa";
import { hora } from "@/lib/projetos";
import type { EntradaLinha, ProjetoResumo } from "../../../src/tipos";

export type Vista = "conversa" | "historico" | "previa" | "painel" | "codigo";
export const VISTAS: [Vista, string][] = [
  ["conversa", "Conversa"],
  ["historico", "Histórico"],
  ["previa", "Prévia"],
  ["painel", "Painel"],
  ["codigo", "Código"],
];

/** O que aconteceu no projeto, do mais novo para o mais antigo: os pedidos e os passos das IAs. É a linha do tempo de verdade. */
function Historico({ linha }: { linha: EntradaLinha[] }) {
  const itens = linha
    .filter((e) => e.passo || e.tipo === "voce")
    .slice(-60)
    .reverse()
    .map((e) => {
      if (!e.passo) return { e, texto: `Você pediu: ${e.texto.split("\n")[0]}` };
      const f = frase(e);
      return { e, texto: `${NOME_PROVEDOR[e.agente]}: ${[f.texto, f.alvo].filter(Boolean).join(" ")}${e.passo.estado === "erro" ? " (falhou)" : ""}` };
    });
  return (
    <div className="historico">
      <h2 className="sr-only">Histórico do projeto</h2>
      {itens.length ? (
        <ol>
          {itens.map(({ e, texto }) => (
            <li key={e.n}>
              <time>{hora(e.quando)}</time>
              {texto}
            </li>
          ))}
        </ol>
      ) : (
        <p>Nada ainda. Os pedidos e o que a IA fizer aparecem aqui.</p>
      )}
      <p className="guia-nota">Voltar para uma versão salva chega depois, junto com o GitHub.</p>
    </div>
  );
}

const DEPOIS = {
  previa: ["A prévia do seu projeto chega depois", "Por enquanto, abra o arquivo principal pela pasta do projeto."],
  painel: ["O Painel do seu projeto chega depois", "Ele vai mudar valores do jogo ou da página sem escrever código."],
  codigo: ["O Código dentro do Codey chega depois", "Por enquanto, os passos da Conversa mostram o que mudou em cada arquivo."],
};

/** As vistas do projeto que não são a conversa. Prévia, Painel e Código ainda não leem os arquivos: a tela diz isso. */
export function VistaDoProjeto({ vista, projeto, linha, onExemplo }: { vista: Exclude<Vista, "conversa">; projeto: ProjetoResumo; linha: EntradaLinha[]; onExemplo: () => void }) {
  return (
    <div className="vista" tabIndex={0} aria-label={VISTAS.find(([v]) => v === vista)![1]}>
      <div className="vista-dentro">
        {vista === "historico" ? (
          <Historico linha={linha} />
        ) : (
          <div className="chega-depois">
            <img src={programando} alt="" />
            <h2>{DEPOIS[vista][0]}</h2>
            <p>{DEPOIS[vista][1]}</p>
            <p>Pasta: {projeto.pasta}</p>
            <button type="button" className="botao" onClick={onExemplo}>
              Ver como vai ser, no exemplo
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
