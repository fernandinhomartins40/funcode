"use client";

import { useActionState, useEffect, useState } from "react";
import { Laptop } from "lucide-react";
import { conectarComputador } from "@/server/acoes-aparelhos";
import { Aviso } from "./aviso";
import { useEnvio } from "./envio";

/** Mostra como o Codey mostra: maiúsculas, em dois grupos de quatro. */
const arrumar = (t: string) => {
  const letras = t.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 8);
  return letras.length > 4 ? `${letras.slice(0, 4)}-${letras.slice(4)}` : letras;
};

/** Primeiro o código, depois a confirmação com o nome do computador. */
export function ConectarComputador() {
  const [estado, enviar, pendente] = useActionState(conectarComputador, null);
  const [codigo, setCodigo] = useState("");
  // "Não é este" volta ao campo sem falar com o servidor.
  const [recusado, setRecusado] = useState<typeof estado>(null);
  const envio = useEnvio(enviar, null);
  // Conectou: o código já foi gasto.
  useEffect(() => {
    if (estado?.ok && !estado.achado) setCodigo("");
  }, [estado]);
  const achado = estado !== recusado ? estado?.achado : undefined;

  if (achado) {
    return (
      <form action={enviar} {...envio} className="space-y-4">
        <input type="hidden" name="codigo" value={achado.codigo} />
        <input type="hidden" name="confirmado" value="sim" />
        <div className="flex items-center gap-4 rounded-xl bg-chao p-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-roxo text-white">
            <Laptop aria-hidden="true" className="h-6 w-6" />
          </span>
          <p role="status">
            <span className="block text-sm text-fraco">Este código é do computador</span>
            <strong className="break-words font-titulo text-lg">{achado.nomePc}</strong>
          </p>
        </div>
        <p className="text-sm text-suave">Confirme só se ele é seu e está na sua frente. Nunca digite um código que outra pessoa mandou.</p>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={pendente} className="btn-primario flex-1">{pendente ? "Aguarde…" : "É meu, conectar"}</button>
          <button type="button" onClick={() => (setRecusado(estado), setCodigo(""))} className="btn-secundario">Não é este</button>
        </div>
      </form>
    );
  }
  return (
    <form action={enviar} {...envio} className="space-y-3">
      <div>
        <label htmlFor="codigo" className="rotulo">Código de 8 letras</label>
        <input
          id="codigo"
          name="codigo"
          value={codigo}
          onChange={(e) => setCodigo(arrumar(e.target.value))}
          required
          minLength={9}
          maxLength={20}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="ABCD-EFGH"
          aria-describedby="codigo-dica"
          className="campo min-h-[64px] text-center font-titulo text-[26px] font-bold uppercase tracking-[0.18em] placeholder:font-semibold placeholder:opacity-75"
        />
        <p id="codigo-dica" className="dica">Vale por 10 minutos e para um computador só.</p>
      </div>
      <button type="submit" disabled={pendente} className="btn-primario w-full">{pendente ? "Aguarde…" : "Continuar"}</button>
      {estado && estado !== recusado && <Aviso ok={estado.ok}>{estado.mensagem}</Aviso>}
    </form>
  );
}
