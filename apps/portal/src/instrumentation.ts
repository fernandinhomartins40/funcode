/** Roda uma vez, quando o servidor sobe. O `if` precisa envolver o import: é ele que tira o código da versão "edge". */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { iniciarPagamentos } = await import("@/server/vigia");
    iniciarPagamentos();
    const { enderecoDaPonte } = await import("@/server/configuracao");
    if (enderecoDaPonte()) (await import("@/server/avisos-de-pedido")).iniciarAvisosDePedido();
  }
}
