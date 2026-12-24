"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, Radio, WifiOff } from "lucide-react";
import { INTERVALO_DO_CELULAR } from "./conexao";
import { LETRAS } from "./palco";
import { MissaoNoCelular } from "./missao-no-celular";
import { CodigoNoCelular, Corpo, Titulo } from "./slide-no-celular";
import type { EstadoDoAluno, VotacaoNaTela } from "./tipos";
import { useConsulta } from "./usar-consulta";

/** A aula no bolso: segue o professor, deixa rever o que passou e recebe o voto. */
export function Celular({ encontroId, inicial }: { encontroId: string; inicial: EstadoDoAluno }) {
  /** Nulo: seguindo o professor. */
  const [ver, setVer] = useState<number | null>(null);
  const url = `/api/aula/${encontroId}${ver ? `?passo=${ver}` : ""}`;
  const { estado, situacao, agora } = useConsulta<EstadoDoAluno>(url, INTERVALO_DO_CELULAR, inicial);
  const rota = useRouter();

  // Encerrou: a página volta do servidor já com o resumo.
  useEffect(() => {
    if (estado.situacao === "encerrada") rota.refresh();
  }, [estado.situacao, rota]);

  const aviso =
    situacao === "sem-rede" ? (
      <>
        <WifiOff aria-hidden="true" className="h-5 w-5 shrink-0" /> Sem conexão. A tela volta sozinha quando a internet voltar.
      </>
    ) : situacao === "sair" ? (
      <a href="/entrar?proximo=/app/aula" className="underline">Sua entrada venceu. Toque para entrar de novo.</a>
    ) : situacao === "sem-acesso" ? (
      "Esta aula não está mais disponível para a sua conta."
    ) : null;
  const faixa = (
    <div role="status" className="sticky top-[68px] z-20 lg:top-3">
      {aviso && <p className="flex items-center gap-2.5 rounded-xl bg-alto px-4 py-3 text-sm font-semibold text-alerta shadow-lg">{aviso}</p>}
    </div>
  );

  if (estado.situacao !== "ao-vivo") {
    return (
      <div className="space-y-4">
        {faixa}
        <div className="painel flex flex-col items-center gap-4 p-7 text-center">
          <img src="/arte/codey-boas-vindas.webp" alt="" className="h-40 w-auto" />
          <h2 className="text-xl font-bold">{estado.situacao === "encerrada" ? "A aula terminou" : "A aula ainda não começou"}</h2>
          <p className="text-suave">{estado.situacao === "encerrada" ? "Montando o resumo." : "Deixe esta tela aberta. Ela muda sozinha quando o professor começar."}</p>
        </div>
      </div>
    );
  }

  const { n, passo, maior, total, slide, votacao, sessao } = estado;
  const revendo = n !== passo;
  const ir = (alvo: number) => setVer(alvo === passo ? null : Math.max(1, Math.min(maior, alvo)));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 text-sm">
        {revendo ? (
          <span className="selo">Revendo o slide {n}</span>
        ) : (
          <span className="selo-lima"><Radio aria-hidden="true" className="h-3.5 w-3.5" /> Ao vivo</span>
        )}
        <span className="text-fraco">
          {slide.momento ? `${slide.momento} · ` : ""}
          {n} de {total}
        </span>
      </div>
      {faixa}
      {estado.missao && <MissaoNoCelular encontroId={encontroId} missao={estado.missao} semRede={situacao === "sem-rede"} depois={agora} />}
      <article aria-live="polite" className="painel grid min-h-[320px] content-start gap-4">
        <Titulo slide={slide} />
        {slide.votacao && votacao ? (
          <Voto key={`${sessao}-${n}`} encontroId={encontroId} sessao={sessao} passo={n} slide={slide.votacao} votacao={votacao} semRede={situacao === "sem-rede"} aoVotar={agora} />
        ) : (
          <Corpo slide={slide} />
        )}
      </article>
      <nav aria-label="Slides da aula" className={`${slide.votacao ? "" : "sticky bottom-[84px] z-20 lg:bottom-4"} flex items-center gap-2 rounded-2xl bg-[#1a1632] p-2 shadow-[0_10px_30px_-12px_rgba(0,0,0,.9),inset_0_0_0_1px_rgba(214,204,255,.14)]`}>
        <button type="button" onClick={() => ir(n - 1)} disabled={n <= 1} className="btn-secundario px-3 disabled:!cursor-default">
          <ChevronLeft aria-hidden="true" className="h-5 w-5" /> Anterior
        </button>
        {revendo ? (
          <>
            <button type="button" onClick={() => setVer(null)} className="btn-primario flex-1 px-3">Voltar ao vivo</button>
            <button type="button" onClick={() => ir(n + 1)} disabled={n >= maior} aria-label="Próximo slide" className="btn-secundario px-3 disabled:!cursor-default">
              <ChevronRight aria-hidden="true" className="h-5 w-5" />
            </button>
          </>
        ) : (
          <p className="flex-1 text-center text-sm text-fraco">Acompanhando o professor</p>
        )}
      </nav>
    </div>
  );
}

function Voto({
  encontroId,
  sessao,
  passo,
  slide,
  votacao,
  semRede,
  aoVotar,
}: {
  encontroId: string;
  sessao: string;
  passo: number;
  slide: { pergunta: string; codigo: string | null; opcoes: string[] };
  votacao: VotacaoNaTela;
  semRede: boolean;
  aoVotar: () => Promise<void>;
}) {
  const [escolha, setEscolha] = useState<number | null>(null);
  const [enviado, setEnviado] = useState<number | null>(null);
  const [mensagem, setMensagem] = useState("");
  const [enviando, setEnviando] = useState(false);
  const meu = votacao.meuVoto ?? enviado;
  const aberta = votacao.situacao === "aberta";
  const fechada = votacao.situacao === "encerrada";
  const total = votacao.totais?.reduce((a, b) => a + b, 0) ?? 0;

  async function enviar() {
    if (escolha === null) return;
    setEnviando(true);
    setMensagem("");
    try {
      const r = await fetch(`/api/aula/${encontroId}/voto`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessao, passo, opcao: escolha }), signal: AbortSignal.timeout(8000) });
      if (r.ok) setEnviado(escolha);
      else setMensagem(((await r.json().catch(() => ({}))) as { erro?: string }).erro ?? "Não foi possível votar agora.");
      await aoVotar();
    } catch {
      setMensagem("Sem conexão: o voto não saiu. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="grid gap-4">
      <p id="pergunta" className="text-[18px] font-semibold leading-snug">{slide.pergunta}</p>
      {slide.codigo && <CodigoNoCelular codigo={slide.codigo} linguagem="" />}
      <div role="radiogroup" aria-labelledby="pergunta" className="grid gap-2.5">
        {slide.opcoes.map((o, i) => {
          const minha = (meu ?? escolha) === i;
          const certa = fechada && votacao.correta === i;
          const pct = total ? Math.round(((votacao.totais?.[i] ?? 0) / total) * 100) : 0;
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={minha}
              disabled={!aberta || meu !== null}
              onClick={() => setEscolha(i)}
              className={`relative flex min-h-[56px] items-center gap-3 overflow-hidden rounded-xl p-3 text-left ${certa ? "shadow-[inset_0_0_0_2.5px_#C9FA45]" : minha ? "bg-roxo/30 shadow-[inset_0_0_0_2px_#b8a6ff]" : "bg-chao shadow-[inset_0_0_0_1.5px_#3b3366]"} ${aberta && meu === null ? "hover:bg-alto" : "cursor-default"}`}
            >
              {fechada && <span aria-hidden="true" className={`absolute inset-y-0 left-0 ${certa ? "bg-lima/20" : "bg-roxo/40"}`} style={{ width: `${pct}%` }} />}
              <span aria-hidden="true" className={`porta relative grid h-8 w-7 shrink-0 place-items-center font-titulo text-sm font-extrabold ${certa ? "bg-lima text-noite" : "bg-roxo text-white"}`}>{LETRAS[i]}</span>
              <span className="relative flex-1 leading-snug">
                {o}
                {minha && meu !== null && <span className="block text-[13px] font-semibold text-lilas">Seu voto</span>}
                {certa && <span className="block text-[13px] font-semibold text-lima">Resposta certa</span>}
              </span>
              {certa && <Check aria-hidden="true" className="relative h-5 w-5 shrink-0 text-lima" />}
              {fechada && <span className="relative shrink-0 font-titulo font-extrabold">{pct}%</span>}
            </button>
          );
        })}
      </div>
      {aberta && meu === null && (
        <button type="button" onClick={enviar} disabled={escolha === null || enviando || semRede} className="btn-primario disabled:!cursor-default">
          {enviando ? "Enviando" : "Enviar voto"}
        </button>
      )}
      <p role="status" className="text-sm text-suave">
        {mensagem ||
          (fechada
            ? votacao.explicacao
            : votacao.situacao === "esperando"
              ? "O professor ainda vai abrir a votação."
              : meu !== null
                ? "Voto enviado. O resultado aparece quando o professor encerrar."
                : "Escolha com calma: o voto é um só e não muda.")}
      </p>
    </div>
  );
}
