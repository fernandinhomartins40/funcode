// Pedidos HTTP ao portal. Nunca segue redirecionamento: a chave do aparelho só vai para o endereço fixo.
const PRAZO_MS = 15_000;
const MAXIMO = 64 * 1024;

/** status 0: não houve resposta (sem internet, prazo, resposta estranha). */
export interface Resposta {
  status: number;
  dados: any;
}
export type Pedir = (metodo: "GET" | "POST" | "DELETE", caminho: string, op?: { chave?: string; corpo?: unknown }) => Promise<Resposta>;

export function criarPedir(portal: string, prazoMs = PRAZO_MS): Pedir {
  return async (metodo, caminho, { chave, corpo } = {}) => {
    try {
      const r = await fetch(portal + caminho, {
        method: metodo,
        redirect: "error",
        signal: AbortSignal.timeout(prazoMs),
        headers: { ...(chave && { Authorization: `Bearer ${chave}` }), ...(corpo !== undefined && { "Content-Type": "application/json" }) },
        ...(corpo !== undefined && { body: JSON.stringify(corpo) }),
      });
      let texto = "";
      const le = new TextDecoder();
      for await (const pedaco of r.body ?? []) {
        texto += le.decode(pedaco as Uint8Array, { stream: true });
        if (texto.length > MAXIMO) return { status: 0, dados: undefined }; // o laço cancela o resto
      }
      let dados: unknown;
      try {
        dados = JSON.parse(texto);
      } catch {
        dados = undefined; // página de erro do nginx: o status basta
      }
      return { status: r.status, dados };
    } catch {
      return { status: 0, dados: undefined };
    }
  };
}
