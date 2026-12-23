"use client";

import { useState } from "react";
import Link from "next/link";
import { Aviso } from "@/components/aviso";
import { Moldura } from "@/components/moldura";

export default function RecuperarSenha() {
  const [estado, setEstado] = useState<{ ok: boolean; texto: string } | null>(null);

  async function pedir(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const resposta = await fetch("/api/recuperar-senha", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))),
    }).catch(() => null);
    const corpo = await resposta?.json().catch(() => ({}));
    setEstado(
      resposta?.ok
        ? { ok: true, texto: "Se houver uma conta com este e-mail, enviamos as instruções." }
        : { ok: false, texto: corpo?.erro ?? "Não foi possível pedir agora. Tente de novo." },
    );
  }

  return (
    <Moldura titulo="Recuperar a senha" subtitulo="Enviamos um link para o seu e-mail.">
      <form method="post" onSubmit={pedir} className="space-y-4">
        {estado && <Aviso ok={estado.ok}>{estado.texto}</Aviso>}
        <div>
          <label htmlFor="email" className="rotulo">E-mail</label>
          <input id="email" name="email" type="email" required autoComplete="email" className="campo" />
        </div>
        <button type="submit" className="btn-primario w-full">Enviar</button>
        <Link href="/entrar" className="inline-flex min-h-[44px] items-center text-sm text-indigo underline">Voltar para entrar</Link>
      </form>
    </Moldura>
  );
}
