// Os dois endereços são fixos: não há tela, arquivo nem rota que mude para onde o Codey conecta.
// A troca por variável de ambiente existe para os testes e só aceita este mesmo computador.
export interface Enderecos {
  portal: string;
  ponte: string;
  deTeste: boolean;
}

function local(valor: string | undefined, protocolo: string): string | undefined {
  try {
    const u = new URL(valor ?? "");
    return u.protocol === protocolo && u.hostname === "127.0.0.1" ? u.origin : undefined;
  } catch {
    return undefined;
  }
}

export function enderecos(env: NodeJS.ProcessEnv = process.env): Enderecos {
  const portal = local(env.CODEY_TESTE_PORTAL, "http:");
  const ponte = local(env.CODEY_TESTE_PONTE, "ws:");
  if (portal && ponte) return { portal, ponte, deTeste: true };
  return { portal: "https://app.funcode.com.br", ponte: "wss://ponte.funcode.com.br", deTeste: false };
}
