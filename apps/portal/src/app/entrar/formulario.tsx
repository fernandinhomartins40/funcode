"use client";

import { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { Aviso } from "@/components/aviso";
import { CampoSenha } from "@/components/campo-senha";
import { acertarAvisos } from "@/lib/avisos-do-aparelho";

export function FormularioEntrar({ destino, podeCriarConta }: { destino: string; podeCriarConta: boolean }) {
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
      else {
        await acertarAvisos();
        return window.location.assign(destino);
      }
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
      <label className="marcar">
        <input type="checkbox" name="manter" />
        <span>Manter conectado por 30 dias. Não marque em computador de outra pessoa.</span>
      </label>
      <button type="submit" disabled={carregando} className="btn-primario w-full">
        {carregando ? "Entrando…" : "Entrar"}
      </button>
      <p className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link href="/recuperar-senha" className="link">Esqueci a senha</Link>
        {podeCriarConta ? <Link href="/cadastro" className="link">Criar conta</Link> : <span className="text-suave">As inscrições ainda não abriram.</span>}
      </p>
    </form>
  );
}
