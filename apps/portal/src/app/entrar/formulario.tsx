"use client";

import { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { Aviso } from "@/components/aviso";
import { CampoSenha } from "@/components/campo-senha";

export function FormularioEntrar({ destino }: { destino: string }) {
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);

  async function entrar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    setErro("");
    setCarregando(true);
    try {
      const r = await signIn("credentials", {
        email: dados.get("email"),
        senha: dados.get("senha"),
        manterConectado: String(dados.get("manter") === "on"),
        redirect: false,
      });
      // Mensagem igual para e-mail que não existe, senha errada e excesso de tentativas.
      if (r?.error) setErro("E-mail ou senha incorretos. Se errou várias vezes, aguarde alguns minutos.");
      else return window.location.assign(destino);
    } catch {
      setErro("Não conseguimos falar com o servidor. Confira a conexão e tente de novo.");
    }
    setCarregando(false);
  }

  return (
    // method="post": se o JavaScript ainda não carregou, a senha não vai parar no endereço.
    <form method="post" onSubmit={entrar} className="space-y-4">
      <Aviso>{erro}</Aviso>
      <div>
        <label htmlFor="email" className="rotulo">E-mail</label>
        <input id="email" name="email" type="email" required autoComplete="username" className="campo" />
      </div>
      <CampoSenha id="senha" name="senha" rotulo="Senha" required />
      <label className="flex min-h-[44px] items-center gap-3 text-sm">
        <input type="checkbox" name="manter" className="h-5 w-5 accent-indigo" />
        Manter conectado por 30 dias (não marque em computador de outra pessoa)
      </label>
      <button type="submit" disabled={carregando} className="btn-primario w-full">
        {carregando ? "Entrando..." : "Entrar"}
      </button>
      <p className="flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/recuperar-senha" className="inline-flex min-h-[44px] items-center text-indigo underline">Esqueci a senha</Link>
        <Link href="/cadastro" className="inline-flex min-h-[44px] items-center font-bold text-indigo underline">Criar conta</Link>
      </p>
    </form>
  );
}
