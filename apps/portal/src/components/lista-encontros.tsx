import { BlocoData, Onde } from "./pecas";
import { dataLonga, faixaHoraria } from "@/lib/datas";
import { contagem, hoje } from "@/lib/texto";

type Encontro = {
  id: string;
  ordem: number;
  titulo: string | null;
  pauta: string | null;
  data: Date;
  horaInicio: string | null;
  horaFim: string | null;
  modalidade: string;
  local: string | null;
  sala: string | null;
  endereco: string | null;
  linkOnline: string | null;
  canceladoEm: Date | null;
  motivoCancelamento: string | null;
};

/** Encontros de uma turma, só para ler. `selo` é o que cada tela quer mostrar ao lado do título. */
export function ListaEncontros<T extends Encontro>({ encontros, selo, acao }: { encontros: T[]; selo?: (e: T) => React.ReactNode; acao?: (e: T) => React.ReactNode }) {
  const proximo = encontros.filter((e) => !e.canceladoEm && e.data >= hoje()).sort((a, b) => a.data.getTime() - b.data.getTime())[0]?.id;
  return (
    <ol className="lista">
      {encontros.map((e) => {
        const eProximo = e.id === proximo;
        return (
          <li key={e.id} className="flex gap-4">
            <BlocoData data={e.data} destaque={eProximo} apagado={!eProximo && e.data < hoje()} />
            <div className="flex-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className={`font-semibold ${e.canceladoEm ? "text-fraco line-through" : ""}`}>{e.titulo || `Encontro ${e.ordem}`}</p>
                {e.canceladoEm ? <span className="selo-perigo">Cancelado</span> : (selo?.(e) ?? (eProximo ? <span className="selo-roxo">{contagem(e.data)}</span> : null))}
              </div>
              <p className="text-sm text-suave">
                {dataLonga(e.data)}
                {e.horaInicio && `, ${faixaHoraria(e.horaInicio, e.horaFim)}`}
              </p>
              {e.pauta && !e.canceladoEm && <p className="mt-1 text-sm text-fraco">{e.pauta}</p>}
              {e.canceladoEm && e.motivoCancelamento && <p className="mt-1 text-sm text-fraco">Motivo: {e.motivoCancelamento}</p>}
              {eProximo && <div className="mt-1"><Onde {...e} /></div>}
              {acao?.(e)}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
