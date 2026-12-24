"use server";

// Computadores do aluno. O dono vem sempre da sessão: o id de um computador de outra pessoa não muda nada.

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { ipDe, liberar, permitir } from "@funcode/auth/limite";
import { MAXIMO_DE_COMPUTADORES, parear, revogar } from "./aparelhos";
import { enderecoDaPonte } from "./configuracao";
import { exigirSessao } from "./guardas";
import type { Resultado } from "./tipos";

const JANELA_MS = 15 * 60_000;
export type RetornoParear = Resultado & {
  /** Falta confirmar: de que computador é o código, e o código para reenviar. */
  achado?: { nomePc: string; codigo: string };
};

export async function conectarComputador(_: RetornoParear | null, dados: FormData): Promise<RetornoParear> {
  const eu = await exigirSessao();
  const falha = (mensagem: string) => ({ ok: false, mensagem });
  if (!enderecoDaPonte()) return falha("Esta função ainda não está ligada.");
  // Por conta e por endereço (uma sala de aula inteira sai pelo mesmo).
  const minha = `parear:${eu.id}`;
  if (!permitir(minha, 10, JANELA_MS) || !permitir(`parear:${ipDe(await headers())}`, 100, JANELA_MS)) return falha("Muitas tentativas. Aguarde 15 minutos.");
  const codigo = String(dados.get("codigo") ?? "");
  const confirmado = dados.get("confirmado") === "sim";
  const r = await parear(eu, codigo, confirmado);
  if (!r.ok) {
    return falha(
      r.motivo === "codigo" ? "Código errado ou vencido. Confira as letras ou peça outro no Codey."
      : r.motivo === "limite" ? `Você já tem ${MAXIMO_DE_COMPUTADORES} computadores. Desconecte um antes.`
      : "Sua conta não pode conectar computadores agora.",
    );
  }
  if (!confirmado) return { ok: true, mensagem: "", achado: { nomePc: r.nomePc, codigo } };
  liberar(minha);
  revalidatePath("/app/perfil", "layout");
  return { ok: true, mensagem: `${r.nomePc} conectado. Pode voltar para o Codey.` };
}

export async function desconectarComputador(dados: FormData): Promise<void> {
  const eu = await exigirSessao();
  await revogar({ id: String(dados.get("id") ?? ""), userId: eu.id }, "aluno");
  revalidatePath("/app/perfil", "layout");
}
