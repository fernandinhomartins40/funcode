// Envia o aviso "há um pedido esperando". A ponte deixa a marca no banco (função `ponte_avisar_pedido`) e o portal
// olha a fila de tempos em tempos: não há segredo entre os dois, e nada se perde se um deles reiniciar.
import { prisma } from "@funcode/db";
import { enviarPush } from "./push";

const INTERVALO_MS = 3_000;
/** Aviso velho (o portal ficou fora) não vale mais: o pedido já deve ter acabado. */
const VALIDADE_MS = 5 * 60_000;

export async function enviarAvisosDePedido(): Promise<void> {
  // Marcar e ler no mesmo comando: dois portais nunca mandam o mesmo aviso.
  const linhas = await prisma.$queryRaw<{ userId: string; dispositivoId: string; criadoEm: Date }[]>`
    UPDATE "ponte_avisos" SET "tratadoEm" = now() AT TIME ZONE 'UTC' WHERE "tratadoEm" IS NULL
    RETURNING "userId", "dispositivoId", "criadoEm"`;
  for (const l of linhas) {
    if (Date.now() - l.criadoEm.getTime() > VALIDADE_MS) continue;
    const dono = await prisma.dispositivo.findFirst({ where: { id: l.dispositivoId, userId: l.userId, revogadoEm: null, user: { situacao: "ATIVO" } }, select: { id: true } });
    if (!dono) continue;
    // Nada da conversa, do comando ou do arquivo: o aviso passa por servidores de terceiros e aparece na tela bloqueada.
    await enviarPush(
      l.userId,
      { titulo: "Fun Code", corpo: "Seu computador está esperando uma resposta sua.", link: `/app/acompanhar?computador=${dono.id}`, assunto: "pedido" },
      { validadeSegundos: 600, urgente: true },
    );
  }
}

export function iniciarAvisosDePedido(): void {
  let rodando = false;
  setInterval(async () => {
    if (rodando) return;
    rodando = true;
    await enviarAvisosDePedido().catch((e) => console.error("Aviso de pedido:", (e as { code?: string; name?: string }).code ?? (e as Error).name));
    rodando = false;
  }, INTERVALO_MS).unref();
}
