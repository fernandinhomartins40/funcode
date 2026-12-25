import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@funcode/auth";
import { destinoSeguro, inicioDoPapel, papelAtivo, temPermissao } from "@funcode/auth/permissao";
import type { Papel } from "@funcode/db";
import { atorDoPainel } from "./ator-do-painel";

// Quem decide o acesso é esta guarda, no servidor, em cada página e ação.

export async function exigirSessao({ permitirSenhaProvisoria = false } = {}) {
  // Chamada já assinada pelo Fuse Control: não há cookie, e o contexto só existe dentro dela.
  const doPainel = atorDoPainel();
  if (doPainel) return doPainel;
  const sessao = await auth();
  if (!sessao?.user?.id) {
    const caminho = destinoSeguro((await headers()).get("x-caminho"), "");
    redirect(caminho ? `/entrar?proximo=${encodeURIComponent(caminho)}` : "/entrar");
  }
  if (sessao.user.precisaTrocarSenha && !permitirSenhaProvisoria) redirect("/trocar-senha");
  return sessao.user;
}

export async function exigirPapel(minimo: Papel) {
  const usuario = await exigirSessao();
  // Conta suspensa perde o papel na hora: resta só a área do aluno, que explica a suspensão.
  const papel = papelAtivo(usuario);
  if (!temPermissao(papel, minimo)) redirect(`${inicioDoPapel(papel)}?erro=sem-permissao`);
  return usuario;
}

export const exigirInstrutor = () => exigirPapel("INSTRUTOR");
export const exigirAdmin = () => exigirPapel("ADMIN");
