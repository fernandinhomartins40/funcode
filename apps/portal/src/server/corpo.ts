/** Muito acima do que qualquer rota recebe, aviso do provedor incluído. */
const MAXIMO = 64 * 1024;

/**
 * Corpo JSON de uma rota pública, ou nulo. Exige o tipo declarado: um formulário de outro site não consegue
 * mandá-lo sem que o navegador peça licença antes.
 */
export async function lerJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    if (!/^application\/json\b/i.test(req.headers.get("content-type") ?? "") || !req.body) return null;
    const partes: Uint8Array[] = [];
    let tamanho = 0;
    // Aos poucos: um corpo enorme é largado no limite, sem ir inteiro para a memória.
    for await (const parte of req.body as unknown as AsyncIterable<Uint8Array>) {
      tamanho += parte.length;
      if (tamanho > MAXIMO) return null;
      partes.push(parte);
    }
    const corpo: unknown = JSON.parse(Buffer.concat(partes).toString("utf8"));
    return typeof corpo === "object" && corpo !== null ? (corpo as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const erro = (mensagem: string, status = 400) => Response.json({ erro: mensagem }, { status });
