import { NOME_PROVEDOR } from "@/lib/projetos";
import { frase } from "@/lib/conversa";
import { hora } from "@/lib/projetos";
import type { EntradaLinha, ProjetoResumo } from "../../../src/tipos";
import { OficinaDoProjeto } from "./OficinaDoProjeto";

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

/** As vistas do projeto que não são a conversa. */
export function VistaDoProjeto({ vista, projeto, linha, onPedir }: { vista: Exclude<Vista, "conversa">; projeto: ProjetoResumo; linha: EntradaLinha[]; onPedir: (texto: string) => void }) {
  return (
    <div className={`vista vista-${vista}`} tabIndex={0} aria-label={VISTAS.find(([v]) => v === vista)![1]}>
      {vista === "historico" ? (
        <div className="vista-dentro">
          <Historico linha={linha} />
        </div>
      ) : (
        <OficinaDoProjeto key={projeto.id} vista={vista} projetoId={projeto.id} nome={projeto.nome} onPedir={onPedir} />
      )}
    </div>
  );
}
