import { ChevronDown, Lightbulb, MessageSquareText } from "lucide-react";
import type { Bloco, Missao } from "@funcode/db/conteudo";
import { plural } from "@/lib/texto";
import { Copiar } from "./copiar";
import { Rico } from "./rico";

const LINGUAGEM = { html: "HTML", css: "CSS", js: "JavaScript", terminal: "Comandos" };

/** Um bloco de lição. Os exercícios são montados pela página, que sabe o que a pessoa já respondeu. */
export function BlocoDaLicao({ bloco: b, missoes }: { bloco: Exclude<Bloco, { tipo: "exercicio" }>; missoes: Missao[] }) {
  switch (b.tipo) {
    case "titulo":
      return (
        <h2 className="flex items-center gap-3 pt-5 text-[22px] font-extrabold sm:text-2xl">
          <span aria-hidden="true" className="porta h-6 w-2.5 shrink-0 bg-lima" />
          {b.texto}
        </h2>
      );
    case "texto":
      return <p className="text-[17px] leading-[1.75]"><Rico>{b.texto}</Rico></p>;
    case "lista": {
      const Lista = b.numerada ? "ol" : "ul";
      return (
        <Lista className="grid gap-2.5">
          {b.itens.map((item, i) => (
            <li key={i} className="flex gap-3 text-[17px] leading-[1.65]">
              {b.numerada ? (
                <span aria-hidden="true" className="porta mt-0.5 grid h-7 w-6 shrink-0 place-items-center bg-roxo font-titulo text-[13px] font-extrabold text-white">{i + 1}</span>
              ) : (
                <span aria-hidden="true" className="porta ml-1.5 mr-1.5 mt-[9px] h-3 w-2.5 shrink-0 bg-lima" />
              )}
              <span><Rico>{item}</Rico></span>
            </li>
          ))}
        </Lista>
      );
    }
    case "codigo":
      return (
        <figure className="overflow-hidden rounded-2xl bg-chao shadow-[inset_0_0_0_1px_rgba(214,204,255,.14)]">
          <figcaption className="flex items-center justify-between gap-3 border-b border-linha py-1.5 pl-4 pr-1.5">
            <span className="text-[13px] font-semibold text-lilas">{LINGUAGEM[b.linguagem]}</span>
            <Copiar texto={b.codigo} className="btn-fantasma min-h-[36px] text-sm" />
          </figcaption>
          <pre tabIndex={0} aria-label={`Código: ${LINGUAGEM[b.linguagem]}`} className="whitespace-pre-wrap break-words p-4 font-mono text-[12.5px] leading-6 sm:text-sm">{b.codigo}</pre>
        </figure>
      );
    case "dica":
      return (
        <aside className="flex gap-3 rounded-2xl bg-alto p-4">
          <Lightbulb aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-lima" />
          <p><strong className="font-titulo font-bold text-lima">Dica. </strong><Rico>{b.texto}</Rico></p>
        </aside>
      );
    case "pedido":
      return <Pedido titulo={b.titulo} texto={b.texto} />;
    case "missao": {
      const m = missoes.find((x) => x.id === b.id);
      return m ? <MissaoDaLicao missao={m} /> : null;
    }
  }
}

/** Pedido-exemplo para copiar e mandar para a IA. */
function Pedido({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <figure className="rounded-2xl bg-[linear-gradient(135deg,rgba(99,57,245,.38),rgba(99,57,245,.16))] p-4 shadow-[inset_0_0_0_1.5px_#6339F5] sm:p-5">
      <figcaption className="mb-3 flex items-center gap-2 font-titulo text-[15px] font-bold">
        <MessageSquareText aria-hidden="true" className="h-5 w-5 shrink-0 text-lima" /> {titulo}
      </figcaption>
      <blockquote className="whitespace-pre-line rounded-xl rounded-tl-sm bg-noite/70 p-4 text-[15.5px] leading-7">{texto}</blockquote>
      <div className="mt-3 flex justify-end">
        <Copiar texto={texto} rotulo="Copiar pedido" className="btn-primario min-h-[40px] px-4 text-sm" />
      </div>
    </figure>
  );
}

function MissaoDaLicao({ missao: m }: { missao: Missao }) {
  return (
    <section aria-labelledby={m.id} className="painel !p-0">
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl bg-roxo px-5 py-4 text-white">
        <h3 id={m.id} className="text-lg font-extrabold">Missão: {m.titulo}</h3>
        <span className="selo-lima">{plural(m.passos.length, "passo", "passos")}</span>
      </header>
      <ol className="p-5">
        {m.passos.map((p, i) => (
          <li key={i} className="relative flex gap-4 pb-6 last:pb-0">
            {/* O fio que liga um passo ao outro. */}
            {i < m.passos.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-4 top-10 w-px bg-linha" />}
            <span aria-hidden="true" className="porta grid h-10 w-8 shrink-0 place-items-center bg-alto font-titulo font-extrabold text-lima">{i + 1}</span>
            <div className="grid flex-1 gap-2">
              <h4 className="pt-1.5 text-[17px] font-bold">{p.titulo}</h4>
              <p><Rico>{p.fazer}</Rico></p>
              <p className="text-sm text-suave"><Rico>{p.porque}</Rico></p>
              {p.pedidoPronto && <Pedido titulo="Pedido pronto" texto={p.pedidoPronto} />}
              <details className="group">
                <summary className="link cursor-pointer list-none text-sm">
                  <ChevronDown aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-180" /> Preciso de uma dica
                </summary>
                <p className="rounded-xl bg-chao p-3.5 text-sm text-suave"><Rico>{p.dica}</Rico></p>
              </details>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
