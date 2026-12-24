import { prisma } from "@funcode/db";
import { conferirPendentes, provedorAtual } from "./compras";
import { pagamento } from "./configuracao";

const INTERVALO_MS = 10 * 60_000;

/** Diz no log como a compra está e, se ligada, confere as cobranças abertas de tempos em tempos. */
export function iniciarPagamentos() {
  const { modo, impedimento } = pagamento();
  // Recusar a compra, e não derrubar o portal: quem já é aluno continua estudando.
  if (impedimento) console.error(`Pagamento desligado. ${impedimento}`);
  if (modo === "desligado") return;
  console.log(`Pagamento em modo ${modo}.`);
  let rodando = false;
  setInterval(async () => {
    const provedor = provedorAtual();
    if (rodando || !provedor) return;
    rodando = true;
    await conferirPendentes(prisma, provedor).catch((e) => console.error("Vigia do pagamento:", e instanceof Error ? e.message : "erro"));
    rodando = false;
  }, INTERVALO_MS).unref();
}
