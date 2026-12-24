// Pedidos HTTP ao portal, ao GitHub e à Cloudflare. Nunca segue redirecionamento: a chave só vai para o endereço fixo.
const PRAZO_MS = 15_000;
const MAXIMO = 64 * 1024;

/** status 0: não houve resposta (sem internet, prazo, resposta estranha). */
export interface Resposta {
  status: number;
  dados: any;
}
export type Pedir = (metodo: "GET" | "POST" | "DELETE", caminho: string, op?: { chave?: string; corpo?: unknown }) => Promise<Resposta>;

export function criarPedir(portal: string, prazoMs = PRAZO_MS, { cabecalhos = {}, maximo = MAXIMO }: { cabecalhos?: Record<string, string>; maximo?: number } = {}): Pedir {
  return async (metodo, caminho, { chave, corpo } = {}) => {
    // Formulário leva o próprio tipo; o resto vai em JSON.
    const formulario = corpo instanceof FormData || corpo instanceof URLSearchParams;
    try {
      const r = await fetch(portal + caminho, {
        method: metodo,
        redirect: "error",
        signal: AbortSignal.timeout(prazoMs),
        headers: { ...cabecalhos, ...(chave && { Authorization: `Bearer ${chave}` }), ...(corpo !== undefined && !formulario && { "Content-Type": "application/json" }) },
        ...(corpo !== undefined && { body: formulario ? corpo : JSON.stringify(corpo) }),
      });
      let texto = "";
      const le = new TextDecoder();
      for await (const pedaco of r.body ?? []) {
        texto += le.decode(pedaco as Uint8Array, { stream: true });
        if (texto.length > maximo) return { status: 0, dados: undefined }; // o laço cancela o resto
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
