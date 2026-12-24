"use server";

// Tudo que é exportado aqui é uma rota pública: cada função começa pela guarda.
// O dono do pedido vem da sessão. Preço nunca é lido do formulário. O CPF passa e não fica.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { permitir } from "@funcode/auth/limite";
import { prisma } from "@funcode/db";
import { lerCpf } from "@/lib/cpf";
import { VERSAO_DO_TERMO } from "@/lib/termo";
import { FalhaNoProvedor } from "./asaas";
import { mudarNoFalso } from "./asaas-falso";
import { cancelarCobranca, comprar, conferirPagamento, provedorAtual, type RetornoDaCompra } from "./compras";
import { registrarAcao } from "./auditoria";
import { exigirAdmin, exigirSessao } from "./guardas";
import type { Resultado } from "./tipos";

const falha = (mensagem: string): Resultado => ({ ok: false, mensagem });
const FORA_DO_AR = "O pagamento está fora do ar no momento. Tente de novo em instantes.";

function atualizar() {
  revalidatePath("/app", "layout");
  revalidatePath("/admin", "layout");
}

export async function inscrever(_: Resultado | null, dados: FormData): Promise<Resultado> {
  const eu = await exigirSessao();
  const provedor = provedorAtual();
  if (!provedor) return falha("As inscrições pelo portal estão fechadas. Nada foi cobrado.");
  if (!permitir(`comprar:${eu.id}`, 15, 15 * 60_000)) return falha("Muitas tentativas. Aguarde alguns minutos.");

  const tipo = dados.get("modalidade");
  if (tipo !== "turma" && tipo !== "online") return falha("Escolha como você quer estudar.");
  const cohortId = String(dados.get("cohortId") ?? "") || null;
  if (tipo === "turma" && !cohortId) return falha("Escolha a turma. Se a sua cidade não aparece, entre na lista de espera.");
  const forma = dados.get("forma");
  if (forma !== "PIX" && forma !== "CREDIT_CARD") return falha("Escolha Pix ou cartão.");
  const cpf = lerCpf(String(dados.get("cpf") ?? "").slice(0, 20));
  if (!cpf) return falha("Confira o CPF: os números não batem.");
  if (dados.get("maior") !== "on") return falha("Confirme que você tem 18 anos ou mais.");
  if (dados.get("aceite") !== "on") return falha("Leia e aceite as condições da inscrição.");
  if (dados.get("versao") !== VERSAO_DO_TERMO) return falha("As condições mudaram enquanto a tela estava aberta. Recarregue a página e leia de novo.");

  let r: RetornoDaCompra;
  try {
    r = await comprar(prisma, provedor, { userId: eu.id, tipo, cohortId, forma, cpf });
  } catch (e) {
    if (e instanceof FalhaNoProvedor) return falha(FORA_DO_AR);
    throw e;
  }
  atualizar();
  if (!r.ok) return r;
  redirect(`/app/inscricao/${r.pagamentoId}`);
}

const meuPagamento = (userId: string, id: unknown) => prisma.payment.findFirst({ where: { id: String(id ?? ""), userId } });

/** A tela pergunta de tempos em tempos. Só o servidor fala com o provedor. */
export async function acompanhar(id: string): Promise<string | null> {
  const eu = await exigirSessao();
  const p = await meuPagamento(eu.id, id);
  const provedor = provedorAtual();
  if (!p || !provedor) return p?.status ?? null;
  // Provedor fora do ar não pode esconder o QR Code de quem está pagando.
  return conferirPagamento(prisma, provedor, p.id).catch(() => p.status);
}

export async function cancelarPedido(dados: FormData): Promise<void> {
  const eu = await exigirSessao();
  const p = await meuPagamento(eu.id, dados.get("id"));
  const provedor = provedorAtual();
  if (!p || !provedor) return;
  await cancelarCobranca(prisma, provedor, p.id).catch(() => null);
  atualizar();
}

const SIMULAR: Record<string, { de: string[]; para: string }> = {
  pagar: { de: ["PENDING", "OVERDUE"], para: "RECEIVED" },
  vencer: { de: ["PENDING"], para: "OVERDUE" },
  estornar: { de: ["RECEIVED"], para: "REFUNDED" },
};

/** Só no modo simulado: faz do lado do Asaas falso o que aconteceria lá e deixa a conferência normal agir. */
export async function simular(dados: FormData): Promise<void> {
  const eu = await exigirSessao();
  const provedor = provedorAtual();
  if (provedor?.modo !== "simulado") return;
  const p = await meuPagamento(eu.id, dados.get("id"));
  const passo = Object.hasOwn(SIMULAR, String(dados.get("passo"))) ? SIMULAR[String(dados.get("passo"))]! : null;
  if (!p?.gatewayId || p.provedor !== "simulado" || !passo) return;
  const c = await provedor.asaas.consultar(p.gatewayId);
  if (c.apagada || !passo.de.includes(c.status)) return;
  await mudarNoFalso(prisma, p.gatewayId, { status: passo.para });
  await conferirPagamento(prisma, provedor, p.id, { forcar: true });
  atualizar();
  redirect(`/app/inscricao/${p.id}`);
}

/** Pergunta ao provedor agora. Não cria, não dá por pago nem devolve dinheiro: só lê. */
export async function conferirAgora(_: Resultado | null, dados: FormData): Promise<Resultado> {
  const ator = await exigirAdmin();
  const provedor = provedorAtual();
  if (!provedor) return falha("O pagamento está desligado: não há a quem perguntar.");
  const p = await prisma.payment.findUnique({ where: { id: String(dados.get("id") ?? "") } });
  if (!p?.gatewayId || p.provedor !== provedor.modo) return falha("Esta cobrança não é do ambiente atual.");
  try {
    const depois = await conferirPagamento(prisma, provedor, p.id, { forcar: true });
    if (depois !== p.status) await registrarAcao(ator, { acao: "pagamento.conferido", entidade: "Payment", entidadeId: p.id, resumo: "Conferência pedida pela equipe" });
    atualizar();
    return { ok: true, mensagem: depois === p.status ? "Conferido: nada mudou." : "Conferido: a situação mudou." };
  } catch {
    return falha(FORA_DO_AR);
  }
}
