/**
 * Logo depois de entrar: os avisos ativados neste navegador por outra pessoa param de chegar.
 * Nunca atrapalha a entrada: sem suporte, sem inscrição ou sem resposta em 3 segundos, segue.
 */
export async function acertarAvisos(): Promise<void> {
  try {
    if (!("serviceWorker" in navigator)) return;
    const registro = await navigator.serviceWorker.getRegistration();
    const inscricao = await registro?.pushManager?.getSubscription();
    if (!inscricao) return;
    await fetch("/api/push/inscrever", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: inscricao.endpoint }),
      signal: AbortSignal.timeout(3_000),
    });
  } catch {
    // A inscrição se acerta quando a pessoa abrir as notificações.
  }
}
