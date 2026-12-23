"use client";

import { useId, useRef } from "react";

/**
 * Botão que abre uma caixa por cima da tela. O `<dialog>` do navegador já prende o foco, fecha com Esc
 * e devolve o foco ao botão. `fecharAoEnviar` serve às ações que não devolvem mensagem.
 */
export function Dialogo({
  rotulo,
  nomeAcessivel,
  titulo,
  classeBotao = "btn-fantasma text-sm",
  fecharAoEnviar = false,
  children,
}: {
  rotulo: React.ReactNode;
  nomeAcessivel?: string;
  titulo: string;
  classeBotao?: string;
  fecharAoEnviar?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={nomeAcessivel} onClick={() => ref.current?.showModal()} className={classeBotao}>
        {rotulo}
      </button>
      <dialog ref={ref} aria-labelledby={id} onSubmit={() => fecharAoEnviar && ref.current?.close()} className="dialogo nao-imprimir">
        <h2 id={id} className="text-xl font-extrabold">{titulo}</h2>
        <div className="mt-3 space-y-3 text-suave">{children}</div>
        <div className="mt-4 flex justify-end border-t border-linha pt-3">
          <button type="button" onClick={() => ref.current?.close()} className="btn-fantasma">Fechar</button>
        </div>
      </dialog>
    </>
  );
}

/** Ação que desfaz ou apaga algo: diz o efeito antes e só então envia. */
export function Confirmar({
  acao,
  campos,
  rotulo,
  nomeAcessivel,
  titulo,
  confirmar,
  classeBotao,
  children,
}: {
  acao: (dados: FormData) => Promise<void>;
  campos: Record<string, string>;
  rotulo: string;
  nomeAcessivel?: string;
  titulo: string;
  confirmar: string;
  classeBotao?: string;
  /** O efeito, e os campos extras que a ação pedir. */
  children: React.ReactNode;
}) {
  return (
    <Dialogo rotulo={rotulo} nomeAcessivel={nomeAcessivel} titulo={titulo} classeBotao={classeBotao ?? "btn-perigo text-sm"} fecharAoEnviar>
      <form action={acao} className="space-y-3">
        {Object.entries(campos).map(([nome, valor]) => (
          <input key={nome} type="hidden" name={nome} value={valor} />
        ))}
        {children}
        <button type="submit" className="btn-destrutivo w-full">{confirmar}</button>
      </form>
    </Dialogo>
  );
}
