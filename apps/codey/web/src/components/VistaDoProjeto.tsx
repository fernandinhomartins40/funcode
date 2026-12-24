import { ocupado } from "@/lib/projetos";
import type { EntradaLinha, ProjetoResumo } from "../../../src/tipos";
import { Historico } from "./Historico";
import { OficinaDoProjeto } from "./OficinaDoProjeto";

export type Vista = "conversa" | "historico" | "previa" | "painel" | "codigo";
export const VISTAS: [Vista, string][] = [
  ["conversa", "Conversa"],
  ["historico", "Histórico"],
  ["previa", "Prévia"],
  ["painel", "Painel"],
  ["codigo", "Código"],
];

/** As vistas do projeto que não são a conversa. */
export function VistaDoProjeto({ vista, projeto, linha, onPedir }: { vista: Exclude<Vista, "conversa">; projeto: ProjetoResumo; linha: EntradaLinha[]; onPedir: (texto: string) => void }) {
  return (
    <div className={`vista vista-${vista}`} tabIndex={0} aria-label={VISTAS.find(([v]) => v === vista)![1]}>
      {vista === "historico" ? (
        <div className="vista-dentro">
          <Historico key={projeto.id} projeto={projeto} linha={linha} ocupado={ocupado(projeto)} onPedir={onPedir} />
        </div>
      ) : (
        <OficinaDoProjeto key={projeto.id} vista={vista} projetoId={projeto.id} nome={projeto.nome} onPedir={onPedir} />
      )}
    </div>
  );
}
