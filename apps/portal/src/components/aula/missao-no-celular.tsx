"use client";

import { useState } from "react";
import { Check, Hand } from "lucide-react";
import { Passos } from "./painel-missao";
import type { MissaoDoAluno } from "./tipos";

/** A missão da aula no celular: onde a pessoa está e o pedido de ajuda. Quem abre a missão é o Codey, no computador. */
export function MissaoNoCelular({ encontroId, missao: m, semRede, depois }: { encontroId: string; missao: MissaoDoAluno; semRede: boolean; depois: () => Promise<void> }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const aberta = m.ajuda?.situacao === "aberta";
  const atendida = m.ajuda?.situacao === "atendida" && m.ajuda.passo === m.passo;
  const comecou = m.resposta === "comecou" || m.passo > 1;

  async function mandar(pedir: boolean) {
    setEnviando(true);
    setErro("");
    try {
      const r = await fetch(`/api/aula/${encontroId}/ajuda`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ missao: m.id, pedir }), signal: AbortSignal.timeout(8000) });
      if (!r.ok) setErro(((await r.json().catch(() => ({}))) as { erro?: string }).erro ?? "Não foi possível agora. Tente de novo.");
      await depois();
    } catch {
      setErro(pedir ? "Sem conexão: o pedido não saiu. Tente de novo." : "Sem conexão: o pedido continua aberto. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-labelledby="missao-da-aula" className="painel grid gap-4">
      <div>
        <p className="text-sm font-semibold text-lima">Missão da aula</p>
        <h2 id="missao-da-aula" className="titulo-painel">{m.titulo}</h2>
      </div>
      {m.terminou ? (
        <p className="flex items-center gap-2 font-semibold"><Check aria-hidden="true" className="h-5 w-5 text-lima" /> Você terminou os {m.total} passos.</p>
      ) : comecou ? (
        <div>
          <p className="mb-2 text-sm tabular-nums text-suave">Passo {m.passo} de {m.total}</p>
          <Passos feitos={m.passo - 1} total={m.total} />
        </div>
      ) : (
        <p className="text-suave">
          {m.resposta === "recusou"
            ? "Você escolheu não começar agora. Se mudar de ideia, abra a missão no Codey, em Missões."
            : m.chegou
              ? "O convite está no Codey do seu computador. Clique em Começar lá."
              : "Abra o Codey no computador, conectado à sua conta: o convite aparece lá."}
        </p>
      )}
      {(!m.terminou || aberta) && (
        <div className={`grid gap-3 rounded-xl bg-chao p-4 ${aberta ? "shadow-[inset_0_0_0_1.5px_#C9FA45]" : ""}`}>
          <p role="status" className="text-sm text-suave">
            <strong className="block text-base text-texto">{aberta ? `Ajuda pedida no passo ${m.ajuda!.passo}` : atendida ? "Pedido atendido" : "Travou em algum ponto?"}</strong>
            {aberta
              ? semRede
                ? "Sem conexão: não dá para saber se o professor já viu."
                : "O pedido chegou ao professor. Pode continuar tentando."
              : atendida
                ? "O professor marcou o seu pedido como atendido."
                : "O professor recebe só a missão e o passo em que você está."}
          </p>
          <button type="button" disabled={enviando || semRede} onClick={() => void mandar(!aberta)} className={aberta ? "btn-secundario" : "btn-primario"}>
            {!aberta && <Hand aria-hidden="true" className="h-5 w-5" />}
            {enviando ? "Enviando" : aberta ? "Cancelar pedido" : atendida ? "Pedir de novo" : "Pedir ajuda"}
          </button>
          {erro && <p role="alert" className="text-sm font-semibold text-alerta">{erro}</p>}
        </div>
      )}
    </section>
  );
}
