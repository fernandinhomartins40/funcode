"use client";

import { Check, Hand, Hourglass, Rocket } from "lucide-react";
import { PARADO_MIN } from "@/lib/aula";
import { plural } from "@/lib/texto";
import { Dialogo } from "../dialogo";
import { Avatar } from "../pecas";
import type { AlunoNaMissao, PainelDaMissao } from "./tipos";

/** Os passos da missão em pedaços: feitos, o de agora e os que faltam. O texto ao lado diz o mesmo. */
export function Passos({ feitos, total, agora = true }: { feitos: number; total: number; agora?: boolean }) {
  return (
    <span aria-hidden="true" className="flex gap-1">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={`h-1.5 flex-1 rounded-full ${i < feitos ? "bg-lima" : i === feitos && agora ? "bg-chao shadow-[inset_0_0_0_1.5px_#C9FA45]" : "bg-chao shadow-[inset_0_0_0_1px_#3b3366]"}`} />
      ))}
    </span>
  );
}

const tempo = (min: number) => (min < 1 ? "agora" : min < 60 ? `há ${min} min` : `há ${Math.floor(min / 60)} h`);

function Situacao({ a }: { a: AlunoNaMissao }) {
  if (a.ajuda) return <span className="selo bg-alerta text-noite"><Hand aria-hidden="true" className="h-3.5 w-3.5" /> Pediu ajuda {tempo(a.ajuda.ha)}</span>;
  if (a.parado !== null) return <span className="selo-alerta"><Hourglass aria-hidden="true" className="h-3.5 w-3.5" /> Parado {tempo(a.parado)}</span>;
  if (a.situacao === "terminou") return <span className="selo-lima"><Check aria-hidden="true" className="h-3.5 w-3.5" /> Terminou</span>;
  if (a.situacao === "fazendo") return <span className="selo-roxo">Fazendo</span>;
  if (a.situacao === "convite") return <span className="selo">Convite na tela</span>;
  if (a.situacao === "recusou") return <span className="selo">Agora não</span>;
  return <span className="selo text-fraco">Codey não conectado</span>;
}

/** Quem recebeu, em que passo está, quem terminou, recusou ou travou. Não há botão que mexa no Codey de ninguém. */
export function PainelDaTurma({ painel, ocupado, mandar }: { painel: PainelDaMissao; ocupado: boolean; mandar: (corpo: Record<string, unknown>) => void }) {
  const { alunos, total, aberta } = painel;
  const conta = (f: (a: AlunoNaMissao) => boolean) => alunos.filter(f).length;
  const travou = (a: AlunoNaMissao) => !!a.ajuda || a.parado !== null;
  const numeros = [
    { rotulo: "Travados", n: conta(travou), cor: "text-alerta" },
    { rotulo: "Fazendo", n: conta((a) => a.situacao === "fazendo" && !travou(a)), cor: "text-lilas" },
    { rotulo: "Terminaram", n: conta((a) => a.situacao === "terminou" && !travou(a)), cor: "text-lima" },
    { rotulo: "Esperando", n: conta((a) => (a.situacao === "convite" || a.situacao === "sem-codey") && !travou(a)), cor: "text-texto" },
    { rotulo: "Agora não", n: conta((a) => a.situacao === "recusou" && !travou(a)), cor: "text-texto" },
  ];
  return (
    <section id="missao-da-aula" aria-labelledby="missao-titulo" className="painel scroll-mt-20">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-sm font-semibold ${aberta ? "text-lima" : "text-fraco"}`}>{aberta ? "Missão aberta para a turma" : "Missão fechada"}</p>
          <h2 id="missao-titulo" className="titulo-painel">{painel.titulo}</h2>
        </div>
        {aberta && (
          <Dialogo rotulo="Fechar missão" titulo="Fechar a missão?" classeBotao="btn-secundario" fecharAoEnviar>
            <p>O convite sai da tela de quem não respondeu e os pedidos de ajuda abertos são cancelados. Quem já começou continua no próprio ritmo.</p>
            <form action={() => mandar({ acao: "fechar-missao" })}>
              <button type="submit" disabled={ocupado} className="btn-destrutivo w-full">Fechar a missão</button>
            </form>
          </Dialogo>
        )}
      </div>

      <dl className="mt-4 grid grid-cols-6 gap-2 sm:grid-cols-5">
        {numeros.map((x, i) => (
          <div key={x.rotulo} className={`flex flex-col-reverse rounded-xl bg-chao px-3 py-2.5 sm:col-span-1 ${i < 3 ? "col-span-2" : "col-span-3"}`}>
            <dt className="text-[13px] leading-tight text-suave">{x.rotulo}</dt>
            <dd className={`font-titulo text-2xl font-extrabold tabular-nums ${x.n ? x.cor : "text-fraco"}`}>{x.n}</dd>
          </div>
        ))}
      </dl>

      {alunos.length ? (
        <ul className="lista mt-4">
          {alunos.map((a, i) => (
            <li key={`${a.nome}-${i}`} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 sm:grid-cols-[auto_minmax(0,1fr)_140px_132px]">
              <Avatar nome={a.nome} />
              <div className="min-w-0">
                <p className="truncate font-semibold">{a.nome}</p>
                <p className="mt-1"><Situacao a={a} /></p>
              </div>
              <div className="col-start-2 sm:col-start-auto">
                {(a.situacao === "fazendo" || a.situacao === "terminou" || a.ajuda) && (
                  <>
                    <p className="mb-1.5 text-sm tabular-nums text-suave">
                      {a.situacao === "terminou" ? plural(total, "passo feito", "passos feitos") : `Passo ${a.passo ?? a.ajuda?.passo} de ${total}`}
                    </p>
                    <Passos feitos={a.situacao === "terminou" ? total : (a.passo ?? a.ajuda!.passo) - 1} total={total} />
                  </>
                )}
              </div>
              {a.ajuda ? (
                <button type="button" disabled={ocupado} onClick={() => mandar({ acao: "atender", pedido: a.ajuda!.id })} aria-label={`Marcar o pedido de ${a.nome} como atendido`} className="btn-primario col-start-2 px-4 sm:col-start-auto">
                  <Check aria-hidden="true" className="h-4 w-4" /> Atendido
                </button>
              ) : (
                <span className="hidden sm:block" />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-fraco">Nenhum aluno com conta ativa nesta turma.</p>
      )}
      <p className="mt-4 border-t border-linha pt-3 text-[13px] leading-relaxed text-fraco">
        Travado é quem pediu ajuda ou está há {PARADO_MIN} minutos ou mais no mesmo passo. Esperando é quem ainda não respondeu ao convite. Você vê só a missão, o passo e a situação: conversa, arquivos e projeto ficam com o aluno.
      </p>
    </section>
  );
}

/** O slide é de missão e ela não está aberta. */
export function AbrirMissao({ titulo, passos, outra, deNovo, ocupado, aoAbrir }: { titulo: string; passos?: number; outra?: string; deNovo: boolean; ocupado: boolean; aoAbrir: () => void }) {
  return (
    <section aria-labelledby="abrir-missao" className="painel flex flex-wrap items-center gap-4">
      <span aria-hidden="true" className="porta grid h-14 w-12 shrink-0 place-items-center bg-roxo text-white"><Rocket className="h-6 w-6" /></span>
      <div className="min-w-0 flex-1 basis-60">
        <h2 id="abrir-missao" className="titulo-painel">{deNovo ? "Abrir a missão de novo" : "Missão deste slide"}</h2>
        <p className="mt-1 text-sm text-suave">
          {titulo}{passos ? `, em ${plural(passos, "passo", "passos")}` : ""}. Chega como convite ao Codey de cada aluno, e nada abre sem o clique dele.
          {outra && ` A missão ${outra} fecha.`}
        </p>
      </div>
      <button type="button" onClick={aoAbrir} disabled={ocupado} className="btn-primario w-full sm:w-auto">Abrir para a turma</button>
    </section>
  );
}
