// O mesmo slide, em coluna, para a tela pequena: o texto corre e o código quebra na largura do aparelho.
import { Lightbulb } from "lucide-react";
import type { SlidePublico, Trecho } from "@funcode/db/roteiro";
import { Rico } from "../rico";
import { colorir, nomeDaLinguagem } from "./codigo";

export function CodigoNoCelular({ codigo, linguagem }: { codigo: string; linguagem: string }) {
  return (
    <figure className="overflow-hidden rounded-2xl bg-chao shadow-[inset_0_0_0_1px_rgba(214,204,255,.14)]">
      {linguagem && <figcaption className="border-b border-linha px-4 py-2 text-[13px] font-semibold text-lilas">{nomeDaLinguagem(linguagem)}</figcaption>}
      <pre tabIndex={0} aria-label="Código" className="whitespace-pre-wrap break-words p-4 font-mono text-[12.5px] leading-6 sm:text-sm">
        {codigo.split("\n").map((l, i) => (
          <span key={i} className="block min-h-[1.5rem]">{colorir(l, linguagem)}</span>
        ))}
      </pre>
    </figure>
  );
}

function Bloco({ b }: { b: Trecho }) {
  switch (b.tipo) {
    case "texto":
      return <p className="text-[17px] leading-[1.7]"><Rico>{b.texto}</Rico></p>;
    case "lista": {
      const Lista = b.numerada ? "ol" : "ul";
      return (
        <Lista className="grid gap-2.5">
          {b.itens.map((item, i) => (
            <li key={i} className="flex gap-3 text-[17px] leading-[1.6]">
              {b.numerada ? (
                <span aria-hidden="true" className="porta mt-0.5 grid h-7 w-6 shrink-0 place-items-center bg-roxo font-titulo text-[13px] font-extrabold text-white">{(b.inicio ?? 1) + i}</span>
              ) : b.marcar ? (
                <span aria-hidden="true" className="mt-1 h-[18px] w-[18px] shrink-0 rounded-[5px] border-2 border-lima" />
              ) : (
                <span aria-hidden="true" className="porta mx-1.5 mt-[9px] h-3 w-2.5 shrink-0 bg-lima" />
              )}
              <span><Rico>{item}</Rico></span>
            </li>
          ))}
        </Lista>
      );
    }
    case "tabela":
      // Em coluna: cada linha da tabela vira um bloco, sem rolagem para o lado.
      return (
        <ul className="lista rounded-2xl bg-chao px-4 py-1">
          {b.linhas.map((l, i) => (
            <li key={i}>
              <p className="font-semibold"><Rico>{l[0]!}</Rico></p>
              <dl className="mt-1 grid gap-1 text-[15px] text-suave">
                {l.slice(1).map((c, j) => (
                  <div key={j}>
                    <dt className="inline text-fraco">{b.cabeca[j + 1]}: </dt>
                    <dd className="inline"><Rico>{c}</Rico></dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      );
    case "codigo":
      return <CodigoNoCelular codigo={b.codigo} linguagem={b.linguagem} />;
    case "pedido":
      return (
        <figure className="rounded-2xl bg-[linear-gradient(135deg,rgba(99,57,245,.38),rgba(99,57,245,.16))] p-4 shadow-[inset_0_0_0_1.5px_#6339F5]">
          <figcaption className="mb-2 flex items-center gap-2 font-titulo text-sm font-bold text-lima">
            <Lightbulb aria-hidden="true" className="h-4 w-4" /> {b.titulo}
          </figcaption>
          <blockquote className="whitespace-pre-line text-[15.5px] leading-7">{b.texto}</blockquote>
        </figure>
      );
  }
}

export function Titulo({ slide, nivel: H = "h2" }: { slide: SlidePublico; nivel?: "h2" | "h3" }) {
  return (
    <H className="flex items-start gap-3 text-[22px] font-extrabold leading-tight">
      <span aria-hidden="true" className="porta mt-0.5 h-6 w-2.5 shrink-0 bg-lima" />
      <span>
        {slide.titulo}
        {slide.parte && <span className="ml-2 whitespace-nowrap font-corpo text-sm font-semibold text-fraco">{slide.parte}</span>}
      </span>
    </H>
  );
}

/** O corpo do slide (a votação é montada por quem usa, que sabe o que a pessoa já fez). */
export function Corpo({ slide }: { slide: SlidePublico }) {
  const a = slide.abertura;
  return (
    <div className="grid gap-4">
      {a && (
        <>
          <p className="font-semibold text-lima">Semana {a.semana} · {a.etapa}</p>
          <dl className="grid gap-3 text-[17px]">
            <div>
              <dt className="text-sm font-semibold text-lilas">Projeto</dt>
              <dd><Rico>{a.projeto}</Rico></dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-lilas">No fim da semana</dt>
              <dd><Rico>{a.entrega}</Rico></dd>
            </div>
          </dl>
        </>
      )}
      {slide.blocos.map((b, i) => (
        <Bloco key={i} b={b} />
      ))}
    </div>
  );
}
