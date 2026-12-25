import { headers } from "next/headers";
import { ipDe } from "@funcode/auth/limite";
import { prisma } from "@funcode/db";
import { atorDoPainel } from "./ator-do-painel";

/** Registro de ação administrativa. Quem chama já passou pela guarda e informa o ator. */
export async function registrarAcao(
  ator: { id: string; nome: string },
  entrada: { acao: string; entidade: string; entidadeId?: string | null; resumo: string },
): Promise<void> {
  try {
    const h = await headers();
    await prisma.adminAuditLog.create({
      data: {
        atorId: ator.id,
        atorNome: atorDoPainel() ? `${ator.nome} (Fuse Control)` : ator.nome,
        acao: entrada.acao,
        entidade: entrada.entidade,
        entidadeId: entrada.entidadeId ?? null,
        resumo: entrada.resumo.slice(0, 500),
        ip: ipDe(h),
        userAgent: h.get("user-agent"),
      },
    });
  } catch (e) {
    // Perder a auditoria é ruim; impedir o administrador de trabalhar é pior.
    console.error("Falha ao registrar auditoria:", e);
  }
}
