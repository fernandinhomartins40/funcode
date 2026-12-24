import { ipDe, permitir } from "@funcode/auth/limite";
import { projetoPublicado } from "@funcode/contratos";
import { exigirAparelho, guardarPublicado } from "@/server/aparelhos";
import { erro, lerJson } from "@/server/corpo";

export const dynamic = "force-dynamic";

/**
 * Onde o projeto está no ar (nulo: saiu do ar). Quem chama é o Codey, com a chave do aparelho, e só mexe em projeto do dono
 * dela. 409: o projeto ainda não existe no portal (ele nasce com o primeiro passo de missão): tentar depois.
 */
export async function POST(req: Request) {
  if (!permitir(`codey-publicado:${ipDe(req.headers)}`, 120, 60_000)) return erro("Muitos pedidos. Aguarde um pouco.", 429);
  const d = await exigirAparelho(req);
  if (!d) return erro("Este computador não está conectado à conta.", 401);
  if (d.suspenso) return erro("A conta está suspensa.", 403);
  const lido = projetoPublicado.safeParse(await lerJson(req));
  if (!lido.success) return erro("Mensagem inválida.");
  const resultado = (await guardarPublicado(d.userId, lido.data)) ? "gravado" : "projeto-desconhecido";
  return Response.json({ resultado }, { status: resultado === "gravado" ? 200 : 409, headers: { "Cache-Control": "no-store" } });
}
