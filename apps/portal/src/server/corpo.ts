/** Corpo JSON de uma rota pública, ou nulo. */
export async function lerJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const corpo: unknown = await req.json();
    return typeof corpo === "object" && corpo !== null ? (corpo as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const erro = (mensagem: string, status = 400) => Response.json({ erro: mensagem }, { status });
