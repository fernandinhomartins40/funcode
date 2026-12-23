"use client";

import { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { Aviso } from "@/components/aviso";
import { CampoSenha } from "@/components/campo-senha";
import { Moldura } from "@/components/moldura";

export default function Cadastro() {
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);

  async function criar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = Object.fromEntries(new FormData(e.currentTarget));
    setErro("");
    setCarregando(true);
    try {
      const resposta = await fetch("/api/cadastro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...dados, maior: dados.maior === "on" }),
      });
      const corpo = await resposta.json().catch(() => ({}));
      if (!resposta.ok) setErro(corpo.erro ?? "Não foi possível criar a conta.");
      else {
        const r = await signIn("credentials", { email: dados.email, senha: dados.senha, redirect: false });
        return window.location.assign(r?.error ? "/entrar" : "/app");
      }
    } catch {
      setErro("Não conseguimos falar com o servidor. Confira a conexão e tente de novo.");
    }
    setCarregando(false);
  }

  return (
    <Moldura titulo="Criar conta">
      <form method="post" onSubmit={criar} className="space-y-4">
        <Aviso>{erro}</Aviso>
        <div>
          <label htmlFor="nome" className="rotulo">Nome completo</label>
          <input id="nome" name="nome" required minLength={3} autoComplete="name" className="campo" />
        </div>
        <div>
          <label htmlFor="email" className="rotulo">E-mail</label>
          <input id="email" name="email" type="email" required autoComplete="email" className="campo" />
        </div>
        <div>
          <label htmlFor="telefone" className="rotulo">
            Telefone <span className="font-normal text-cinza">(opcional)</span>
          </label>
          <input id="telefone" name="telefone" type="tel" autoComplete="tel" className="campo" />
        </div>
        <CampoSenha id="senha" name="senha" rotulo="Senha (ao menos 8 caracteres)" required minLength={8} autoComplete="new-password" />
        <CampoSenha id="confirmarSenha" name="confirmarSenha" rotulo="Repita a senha" required autoComplete="new-password" />
        <label className="flex min-h-[44px] items-center gap-3 text-sm">
          <input type="checkbox" name="maior" required className="h-5 w-5 accent-indigo" />
          Tenho 18 anos ou mais
        </label>
        <button type="submit" disabled={carregando} className="btn-primario w-full">
          {carregando ? "Criando..." : "Criar conta"}
        </button>
        <p className="text-center text-sm">
          Já tem conta?{" "}
          <Link href="/entrar" className="inline-flex min-h-[44px] items-center font-bold text-indigo underline">Entrar</Link>
        </p>
      </form>
    </Moldura>
  );
}
