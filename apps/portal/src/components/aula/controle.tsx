"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, EyeOff, Hand, MonitorPlay, Smartphone, WifiOff } from "lucide-react";
import { semSegredo, type Slide } from "@funcode/db/roteiro";
import { plural } from "@/lib/texto";
import { Dialogo } from "../dialogo";
import { useComando, useTeclas } from "./comando";
import { LETRAS, Palco, type Entrada } from "./palco";
import { AbrirMissao, PainelDaTurma } from "./painel-missao";
import type { EstadoDoProfessor } from "./tipos";
import { useConsulta } from "./usar-consulta";

/** A mesa do professor. O que está no quadro é o que a turma vê; o resto é só dele. */
export function Controle({ encontroId, sessao, slides, inicial, entrada }: { encontroId: string; sessao: string; slides: Slide[]; inicial: EstadoDoProfessor; entrada: Entrada }) {
  const { estado, situacao, agora } = useConsulta<EstadoDoProfessor>(`/api/aula/${encontroId}/professor`, 2000, inicial, 5000);
  const { mandar, enviando, erro } = useComando(encontroId, agora);
  const rota = useRouter();

  const vivo = estado.situacao === "ao-vivo" && estado.sessao === sessao ? estado : null;
  useEffect(() => {
    if (!vivo) rota.refresh();
  }, [vivo, rota]);

  const passo = vivo?.passo ?? 1;
  const ir = (para: number) => vivo && para >= 1 && para <= slides.length && para !== passo && void mandar({ acao: "ir", sessao, de: passo, para });
  useTeclas({ ArrowRight: () => ir(passo + 1), PageDown: () => ir(passo + 1), " ": () => ir(passo + 1), ArrowLeft: () => ir(passo - 1), PageUp: () => ir(passo - 1) });

  const slide = slides[passo - 1];
  if (!vivo || !slide) return <p className="painel text-suave">Atualizando a aula.</p>;

  const v = vivo.votacoes.find((x) => x.passo === passo);
  const esquecidas = vivo.votacoes.filter((x) => x.aberta && x.passo !== passo);
  const totalDeVotos = v?.totais.reduce((a, b) => a + b, 0) ?? 0;
  const naTela = slide.votacao && {
    situacao: !v ? ("esperando" as const) : v.aberta ? ("aberta" as const) : ("encerrada" as const),
    votos: totalDeVotos,
    meuVoto: null,
    ...(v && !v.aberta && { totais: v.totais, correta: slide.votacao.correta, explicacao: slide.votacao.explicacao }),
  };
  const missao = vivo.missao;
  const missaoAberta = missao?.aberta ? missao : null;
  const pedidos = missaoAberta?.alunos.filter((a) => a.ajuda).length ?? 0;
  const votar = (acao: string, n = passo) => void mandar({ acao, sessao, passo: n });

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm text-suave">
            <Smartphone aria-hidden="true" className="h-4 w-4 text-lima" />
            {plural(vivo.acompanhando, "celular acompanhando", "celulares acompanhando")}
          </p>
          <div role="status" className="order-last w-full empty:hidden">
            {pedidos > 0 && (
              <a href="#missao-da-aula" className="flex min-h-[48px] items-center gap-2.5 rounded-xl bg-alerta px-4 py-2 font-semibold text-noite">
                <Hand aria-hidden="true" className="h-5 w-5 shrink-0" />
                <span className="flex-1">{plural(pedidos, "aluno pediu ajuda", "alunos pediram ajuda")}</span>
                <span className="text-sm underline">Ver quem</span>
              </a>
            )}
          </div>
          <button type="button" onClick={() => window.open(`/professor/aula/${encontroId}/telao`, `telao-${encontroId}`, "popup,width=1280,height=720")} className="btn-secundario">
            <MonitorPlay aria-hidden="true" className="h-5 w-5" /> Abrir o telão
          </button>
        </div>

        <div role="status">
          {(situacao !== "ligada" || erro) && (
            <p className="flex items-center gap-2.5 rounded-xl bg-alto px-4 py-3 text-sm font-semibold text-alerta">
              <WifiOff aria-hidden="true" className="h-5 w-5 shrink-0" /> {situacao === "sair" ? "Sua entrada venceu. Entre de novo: a aula continua no mesmo slide." : erro || "Sem conexão. A aula continua no mesmo slide."}
            </p>
          )}
        </div>

        <figure aria-label={`No telão agora: ${slide.titulo}`} className="overflow-hidden rounded-2xl shadow-[0_0_0_1px_rgba(214,204,255,.18),0_24px_50px_-30px_rgba(0,0,0,.9)]">
          <Palco slide={semSegredo(slide)} votacao={naTela} numero={passo} total={slides.length} entrada={entrada} miniatura />
        </figure>

        <div className="sticky bottom-[84px] z-20 flex items-center gap-2 rounded-2xl bg-[#1a1632] p-2 shadow-[0_10px_30px_-12px_rgba(0,0,0,.9),inset_0_0_0_1px_rgba(214,204,255,.14)] lg:bottom-4">
          <button type="button" onClick={(e) => e.detail < 2 && ir(passo - 1)} disabled={passo <= 1 || enviando} className="btn-secundario flex-1">
            <ChevronLeft aria-hidden="true" className="h-5 w-5" /> Voltar
          </button>
          <p aria-live="polite" className="shrink-0 px-1 text-center font-titulo font-bold tabular-nums sm:px-4">
            <span className="sr-only">Slide </span>
            {passo} de {slides.length}
          </p>
          <button type="button" onClick={(e) => e.detail < 2 && ir(passo + 1)} disabled={passo >= slides.length || enviando} className="btn-primario flex-[1.6]">
            Avançar <ChevronRight aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        {slide.votacao && (
          <section aria-labelledby="votacao" className="painel">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="votacao" className="titulo-painel">Votação deste slide</h2>
              {!v ? (
                <button type="button" onClick={() => votar("abrir-votacao")} disabled={enviando} className="btn-primario">Abrir votação</button>
              ) : v.aberta ? (
                <button type="button" onClick={() => votar("encerrar-votacao")} disabled={enviando} className="btn-primario">Encerrar e mostrar</button>
              ) : (
                <span className="selo">Encerrada</span>
              )}
            </div>
            <p className="mt-1 text-sm text-fraco">
              {!v ? "A turma vê a pergunta e só vota depois de você abrir." : `${plural(totalDeVotos, "voto", "votos")}. ${v.aberta ? "A turma não vê os números enquanto você não encerrar." : "A turma já vê o resultado."}`}
            </p>
            <ul className="mt-3 grid gap-2">
              {slide.votacao.opcoes.map((o, i) => (
                <li key={i} className="flex items-center gap-3 rounded-xl bg-chao p-3 text-sm">
                  <span aria-hidden="true" className={`porta grid h-8 w-7 shrink-0 place-items-center font-titulo font-extrabold ${slide.votacao!.correta === i ? "bg-lima text-noite" : "bg-roxo text-white"}`}>{LETRAS[i]}</span>
                  <span className="flex-1">
                    {o}
                    {slide.votacao!.correta === i && <span className="block text-[13px] font-semibold text-lima">Certa (só você vê antes de encerrar)</span>}
                  </span>
                  {v && <span className="shrink-0 font-titulo text-lg font-extrabold tabular-nums">{v.totais[i]}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {slide.missao && missaoAberta?.missao !== slide.missao && (
          <AbrirMissao titulo={slide.titulo} outra={missaoAberta?.titulo} deNovo={missao?.missao === slide.missao} passos={missao?.missao === slide.missao ? missao.total : undefined} ocupado={enviando} aoAbrir={() => votar("abrir-missao")} />
        )}
        {missao && (missao.aberta || missao.missao === slide.missao) && <PainelDaTurma painel={missao} ocupado={enviando} mandar={(corpo) => void mandar({ ...corpo, sessao })} />}

        {esquecidas.map((x) => (
          <p key={x.passo} className="painel flex flex-wrap items-center justify-between gap-3 !py-3 text-sm">
            <span>A votação do slide {x.passo} continua aberta.</span>
            <button type="button" onClick={() => votar("encerrar-votacao", x.passo)} className="btn-secundario">Encerrar</button>
          </p>
        ))}
      </div>

      <div className="space-y-4">
        <section aria-labelledby="notas" className="painel">
          <h2 id="notas" className="titulo-painel flex items-center gap-2">
            <EyeOff aria-hidden="true" className="h-5 w-5 text-lima" /> Só você vê
          </h2>
          {slide.notas?.length || slide.resposta ? (
            <ul className="lista mt-3 text-sm leading-relaxed text-suave">
              {slide.resposta && <li><strong className="text-lima">Resposta: </strong>{slide.resposta}</li>}
              {slide.notas?.map((n, i) => <li key={i}>{n}</li>)}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-fraco">Sem anotação neste slide.</p>
          )}
        </section>

        <section aria-labelledby="seguir" className="painel">
          <h2 id="seguir" className="titulo-painel mb-2">A seguir</h2>
          {passo === slides.length ? (
            <p className="text-sm text-fraco">Este é o último slide.</p>
          ) : (
            <ol className="lista">
              {slides.slice(passo, passo + 3).map((s, i) => (
                <li key={i} className="flex gap-3 !py-2 text-sm">
                  <span className="w-6 shrink-0 font-titulo font-bold tabular-nums text-fraco">{passo + i + 1}</span>
                  <span>
                    {s.titulo} {s.parte && <span className="text-fraco">({s.parte})</span>}
                    {s.votacao && <span className="block text-fraco">{s.votacao.pergunta}</span>}
                  </span>
                </li>
              ))}
            </ol>
          )}
          <details className="group mt-2">
            <summary className="link cursor-pointer list-none text-sm">Todos os slides</summary>
            <ol className="mt-1 grid gap-1">
              {slides.map((s, i) => (
                <li key={i}>
                  <button type="button" onClick={() => ir(i + 1)} aria-current={i + 1 === passo ? "step" : undefined} className={`flex min-h-[40px] w-full items-center gap-3 rounded-lg px-2 text-left text-sm ${i + 1 === passo ? "bg-roxo font-semibold text-white" : "hover:bg-alto"}`}>
                    <span className="w-6 shrink-0 tabular-nums opacity-80">{i + 1}</span>
                    <span>{s.titulo} {s.parte && <span className="opacity-80">({s.parte})</span>}</span>
                  </button>
                </li>
              ))}
            </ol>
          </details>
        </section>

        <Dialogo rotulo="Encerrar a aula" titulo="Encerrar a aula?" classeBotao="btn-secundario w-full">
          <p>Os celulares passam a mostrar o resumo. As votações e a missão abertas fecham. Dá para retomar depois, do mesmo slide.</p>
          <button type="button" onClick={() => void mandar({ acao: "encerrar", sessao })} disabled={enviando} className="btn-destrutivo w-full">Encerrar agora</button>
        </Dialogo>
      </div>
    </div>
  );
}
