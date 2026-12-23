"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Check, Lightbulb, X } from "lucide-react";
import { responderExercicio } from "@/server/acoes-conta";
import type { ExercicioPublico, Resposta, Retorno } from "@/server/exercicios";
import { Rico } from "./rico";

const TIPO = {
  "caca-ao-erro": ["Caça ao erro", "Toque em uma linha para marcar."],
  "preveja-o-resultado": ["Preveja", ""],
  complete: ["Complete", ""],
  ordene: ["Ordene", "Use as setas para colocar na ordem."],
};

const MOLDE_CODIGO = "overflow-hidden rounded-xl bg-chao font-mono text-[12.5px] leading-6 shadow-[inset_0_0_0_1px_rgba(214,204,255,.14)] sm:text-sm";

export function Exercicio({ licaoId, exercicio: e, numero, total }: { licaoId: string; exercicio: ExercicioPublico; numero: number; total: number }) {
  const salva = e.resolvido?.resposta;
  const [linha, setLinha] = useState<number | null>(typeof salva === "number" ? salva : null);
  const [opcao, setOpcao] = useState<string | null>(typeof salva === "string" ? salva : null);
  const [ordem, setOrdem] = useState<string[]>(Array.isArray(salva) ? salva : e.opcoes);
  const [retorno, setRetorno] = useState<Retorno | null>(e.resolvido ? { ok: true, acertou: true, explicacao: e.resolvido.explicacao } : null);
  const [enviando, iniciar] = useTransition();
  const rota = useRouter();

  const resposta: Resposta | null = e.tipo === "caca-ao-erro" ? linha : e.tipo === "ordene" ? ordem : opcao;
  const acertou = retorno?.ok === true && retorno.acertou;
  const errou = retorno?.ok === true && !retorno.acertou;
  /** Cor do que está escolhido, conforme o retorno. */
  const marca = acertou ? "bg-lima text-noite" : errou ? "bg-[#4a2438] text-texto shadow-[inset_0_0_0_2px_#ff9c9c]" : "bg-roxo text-white";

  function mudar(fazer: () => void) {
    if (acertou || enviando) return;
    fazer();
    setRetorno(null);
  }
  const mover = (i: number, para: -1 | 1) =>
    mudar(() => {
      const nova = [...ordem];
      [nova[i], nova[i + para]] = [nova[i + para]!, nova[i]!];
      setOrdem(nova);
    });
  const conferir = () =>
    iniciar(async () => {
      try {
        const r = await responderExercicio(licaoId, e.id, resposta);
        setRetorno(r);
        // A contagem de exercícios resolvidos da página acompanha.
        if (r.ok && r.acertou) rota.refresh();
      } catch {
        setRetorno({ ok: false, mensagem: "Não deu para conferir. Verifique a internet e tente de novo." });
      }
    });

  return (
    <section id={e.id} aria-labelledby={`${e.id}-titulo`} className={`painel !p-0 ${acertou ? "!shadow-[inset_0_0_0_2px_#C9FA45]" : "!shadow-[inset_0_0_0_1.5px_#766bb0]"}`}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-linha px-4 py-3 sm:px-5">
        <h3 id={`${e.id}-titulo`} className="flex items-center gap-2.5 font-titulo font-bold">
          <span aria-hidden="true" className={`porta grid h-8 w-7 place-items-center text-sm font-extrabold ${acertou ? "bg-lima text-noite" : "bg-roxo text-white"}`}>
            {acertou ? <Check className="h-4 w-4" /> : "?"}
          </span>
          {TIPO[e.tipo][0]}
        </h3>
        <span className="text-[13px] text-fraco">Exercício {numero} de {total}</span>
      </header>

      <div className="grid gap-4 p-4 sm:p-5">
        <div>
          <p className="text-[17px] font-semibold leading-7"><Rico>{e.enunciado}</Rico></p>
          {!acertou && TIPO[e.tipo][1] && <p className="mt-1 text-sm text-fraco">{TIPO[e.tipo][1]}</p>}
        </div>

        {e.tipo === "caca-ao-erro" && (
          <div role="group" aria-label="Linhas do código" className={`${MOLDE_CODIGO} py-2`}>
            {e.codigo!.split("\n").map((texto, i) => {
              const escolhida = linha === i + 1;
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={escolhida}
                  aria-label={`Linha ${i + 1}: ${texto.trim() || "vazia"}`}
                  disabled={acertou || !texto.trim()}
                  onClick={() => mudar(() => setLinha(i + 1))}
                  className={`flex min-h-[34px] w-full items-start gap-3 px-3 py-1 text-left disabled:cursor-default ${escolhida ? marca : "enabled:hover:bg-alto"}`}
                >
                  <span aria-hidden="true" className={`w-5 shrink-0 select-none text-right ${escolhida ? "" : "text-fraco"}`}>{i + 1}</span>
                  <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{texto}</span>
                </button>
              );
            })}
          </div>
        )}

        {e.codigo && e.tipo !== "caca-ao-erro" && (
          <pre className={`${MOLDE_CODIGO} whitespace-pre-wrap break-words p-4`}>
            {e.tipo === "complete"
              ? e.codigo.split(/_{4,}/).flatMap((parte, i) =>
                  i === 0
                    ? [parte]
                    : [
                        <span key={i} className={`mx-0.5 inline-block min-w-[6ch] rounded-md px-2 text-center font-bold ${opcao ? marca : "border-b-2 border-dashed border-lima bg-alto"}`}>
                          {opcao ?? <><span aria-hidden="true">?</span><span className="sr-only">lacuna</span></>}
                        </span>,
                        parte,
                      ],
                )
              : e.codigo}
          </pre>
        )}

        {(e.tipo === "preveja-o-resultado" || e.tipo === "complete") && (
          <fieldset disabled={acertou} className={e.tipo === "complete" ? "flex flex-wrap gap-2" : "grid gap-2"}>
            <legend className="sr-only">Opções</legend>
            {e.opcoes.map((o) => {
              const escolhida = opcao === o;
              return (
                <label
                  key={o}
                  className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl px-4 py-2.5 has-[:disabled]:cursor-default has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-lima ${escolhida ? marca : "bg-alto hover:bg-linha"} ${e.tipo === "complete" ? "font-mono" : ""} ${acertou && !escolhida ? "opacity-50" : ""}`}
                >
                  <input type="radio" name={e.id} value={o} checked={escolhida} onChange={() => mudar(() => setOpcao(o))} className="sr-only" />
                  <span aria-hidden="true" className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${escolhida ? "border-current" : "border-contorno"}`}>
                    {escolhida && <span className="h-2.5 w-2.5 rounded-full bg-current" />}
                  </span>
                  <span>{o}</span>
                </label>
              );
            })}
          </fieldset>
        )}

        {e.tipo === "ordene" && (
          <ol className="grid gap-2">
            {ordem.map((item, i) => (
              <li key={item} className={`flex min-h-[56px] items-center gap-3 rounded-xl py-1.5 pl-3 pr-1.5 ${acertou ? "bg-lima text-noite" : errou ? "bg-alto shadow-[inset_0_0_0_1.5px_#ff9c9c]" : "bg-alto"}`}>
                <span aria-hidden="true" className="w-5 shrink-0 text-center font-titulo font-extrabold">{i + 1}</span>
                <span className="flex-1 leading-6">{item}</span>
                {!acertou && (
                  <span className="flex shrink-0 flex-col gap-1 sm:flex-row">
                    <button type="button" aria-label={`Subir: ${item}`} disabled={i === 0} onClick={() => mover(i, -1)} className="grid h-9 w-11 place-items-center rounded-lg bg-chao enabled:hover:bg-roxo disabled:opacity-30 sm:h-11">
                      <ArrowUp aria-hidden="true" className="h-4 w-4" />
                    </button>
                    <button type="button" aria-label={`Descer: ${item}`} disabled={i === ordem.length - 1} onClick={() => mover(i, 1)} className="grid h-9 w-11 place-items-center rounded-lg bg-chao enabled:hover:bg-roxo disabled:opacity-30 sm:h-11">
                      <ArrowDown aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}

        <div aria-live="polite" className="grid gap-4 empty:hidden">
          {acertou && (
            <div className="flex gap-3 rounded-xl bg-chao p-4">
              <Check aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-lima" />
              <p><strong className="font-titulo font-bold text-lima">Certo. </strong><Rico>{retorno.explicacao}</Rico></p>
            </div>
          )}
          {errou && (
            <div className="grid gap-2 rounded-xl bg-chao p-4">
              <p className="flex items-center gap-3 font-titulo font-bold text-perigo">
                <X aria-hidden="true" className="h-5 w-5 shrink-0" /> Ainda não é essa. Tente de novo.
              </p>
              <p className="flex gap-3">
                <Lightbulb aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-alerta" />
                <span><Rico>{retorno.dica}</Rico></span>
              </p>
            </div>
          )}
          {retorno?.ok === false && <p className="rounded-xl bg-chao p-4 text-perigo">{retorno.mensagem}</p>}
        </div>

        {!acertou && (
          <button type="button" onClick={conferir} disabled={resposta === null || enviando} className="btn-primario justify-self-start disabled:cursor-not-allowed disabled:!bg-alto disabled:!text-fraco disabled:!opacity-100 max-sm:justify-self-stretch">
            {enviando ? "Conferindo…" : "Conferir resposta"}
          </button>
        )}
      </div>
    </section>
  );
}
