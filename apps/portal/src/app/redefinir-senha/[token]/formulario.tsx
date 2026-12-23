"use client";

import { useState } from "react";
import { Aviso } from "@/components/aviso";
import { CampoSenha } from "@/components/campo-senha";

export function FormularioNovaSenha({ token }: { token: string }) {
  const [erro, setErro] = useState("");

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    if (dados.get("senha") !== dados.get("confirmar")) return setErro("As senhas não são iguais.");
    const resposta = await fetch("/api/redefinir-senha", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, senha: dados.get("senha") }),
    }).catch(() => null);
    if (resposta?.ok) return window.location.assign("/entrar?senha=nova");
    setErro((await resposta?.json().catch(() => ({})))?.erro ?? "Não foi possível salvar agora.");
  }

  return (
    <form method="post" onSubmit={salvar} className="space-y-4">
      <Aviso>{erro}</Aviso>
      <CampoSenha id="senha" name="senha" rotulo="Senha nova (ao menos 8 caracteres)" required minLength={8} autoComplete="new-password" />
      <CampoSenha id="confirmar" name="confirmar" rotulo="Repita a senha" required autoComplete="new-password" />
      <button type="submit" className="btn-primario w-full">Salvar senha</button>
    </form>
  );
}
