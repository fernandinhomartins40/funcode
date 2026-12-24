import { Fragment } from "react";
import { Check, ChevronDown, House } from "lucide-react";
import type { SlidePublico } from "@funcode/db/roteiro";
import { LETRAS } from "./palco";
import { CodigoNoCelular, Corpo } from "./slide-no-celular";

type Visto = {
  slide: SlidePublico;
  resposta?: string;
  votacao: { correta: number; explicacao: string; totais: number[]; meuVoto: number | null } | null;
};

/** O que fica da aula, para quem esteve e para quem faltou. */
export function Resumo({ vistos, casa }: { titulo: string; vistos: Visto[]; casa: SlidePublico[] }) {
  // O que é para casa aparece só no quadro de cima, mesmo quando o professor chegou até lá.
  const daAula = vistos.filter((v) => !v.slide.casa);
  return (
    <div className="space-y-4">
      {casa.length > 0 && (
        <section aria-labelledby="casa" className="rounded-2xl bg-roxo p-5 text-white">
          <h2 id="casa" className="flex items-center gap-2 text-xl font-extrabold">
            <House aria-hidden="true" className="h-5 w-5 text-lima" /> Para fazer em casa
          </h2>
          {casa.map((s, i) => (
            <div key={i} className="mt-4 grid gap-3">
              {casa[i - 1]?.titulo !== s.titulo && <h3 className="font-bold text-lima">{s.titulo}</h3>}
              <Corpo slide={s} />
            </div>
          ))}
        </section>
      )}
      <h2 className="pt-2 text-xl font-extrabold">O que vimos na aula</h2>
      <p className="!mt-1 text-sm text-fraco">Toque em um assunto para abrir. As votações já vêm abertas.</p>
      {agrupar(daAula).map((grupo, i) => (
        <details key={i} open={!!grupo[0]!.slide.votacao} className="painel group !p-0">
          <summary className="flex min-h-[60px] cursor-pointer list-none items-center gap-3 rounded-2xl px-5 py-3 [&::-webkit-details-marker]:hidden">
            <span aria-hidden="true" className="porta h-6 w-2 shrink-0 bg-lima" />
            <h3 className="flex-1 font-titulo text-[17px] font-bold leading-snug">{grupo[0]!.slide.titulo}</h3>
            <ChevronDown aria-hidden="true" className="h-5 w-5 shrink-0 text-fraco group-open:rotate-180" />
          </summary>
          <div className="grid gap-4 px-5 pb-5">
            {grupo.map(({ slide, resposta, votacao }, j) => (
              <Fragment key={j}>
          {slide.votacao ? (
            <div className="grid gap-3">
              <p className="font-semibold leading-snug">{slide.votacao.pergunta}</p>
              {slide.votacao.codigo && <CodigoNoCelular codigo={slide.votacao.codigo} linguagem="" />}
              <ol className="grid gap-2">
                {slide.votacao.opcoes.map((o, n) => {
                  const certa = votacao?.correta === n;
                  const total = votacao?.totais.reduce((a, b) => a + b, 0) ?? 0;
                  return (
                    <li key={n} className={`flex items-center gap-3 rounded-xl bg-chao p-3 text-[15px] ${certa ? "shadow-[inset_0_0_0_2px_#C9FA45]" : ""}`}>
                      <span aria-hidden="true" className={`porta grid h-8 w-7 shrink-0 place-items-center font-titulo text-sm font-extrabold ${certa ? "bg-lima text-noite" : "bg-roxo text-white"}`}>{LETRAS[n]}</span>
                      <span className="flex-1 leading-snug">
                        {o}
                        {certa && <span className="block text-[13px] font-semibold text-lima">Resposta certa</span>}
                        {votacao?.meuVoto === n && <span className="block text-[13px] font-semibold text-lilas">Seu voto</span>}
                      </span>
                      {certa && <Check aria-hidden="true" className="h-5 w-5 shrink-0 text-lima" />}
                      {total > 0 && <span className="shrink-0 font-titulo font-extrabold">{Math.round(((votacao!.totais[n] ?? 0) / total) * 100)}%</span>}
                    </li>
                  );
                })}
              </ol>
              <p className="text-sm text-suave">{votacao ? votacao.explicacao : "Esta pergunta não foi aberta para votação."}</p>
            </div>
          ) : (
            <Corpo slide={slide} />
          )}
          {resposta && (
            <p className="rounded-xl bg-chao p-3.5 text-[15px]">
              <strong className="text-lima">Resposta: </strong>
              {resposta}
            </p>
          )}
              </Fragment>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}

/** Um assunto partido em vários slides vira um item só. */
function agrupar(vistos: Visto[]) {
  return vistos.reduce<Visto[][]>((grupos, v) => {
    const ultimo = grupos.at(-1);
    if (ultimo && !v.slide.votacao && ultimo[0]!.slide.titulo === v.slide.titulo) ultimo.push(v);
    else grupos.push([v]);
    return grupos;
  }, []);
}
