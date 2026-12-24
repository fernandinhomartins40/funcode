import { ipDe, permitir } from "@funcode/auth/limite";
import { chaveDe, exigirAparelho } from "@/server/aparelhos";
import { erro } from "@/server/corpo";
import { assinarPasse, chaveDoPasse, temAcessoAtivo } from "@/server/passe";

export const dynamic = "force-dynamic";

/** O passe de 14 dias deste aparelho. `passe` nulo não é erro: a conta não tem curso aberto ou o portal não assina passes. */
export async function GET(req: Request) {
  if (!permitir(`codey-passe:${ipDe(req.headers)}`, 300, 60_000)) return erro("Muitos pedidos. Aguarde um pouco.", 429);
  const d = await exigirAparelho(req);
  if (!d) return erro("Este computador não está conectado à conta.", 401);
  if (d.suspenso) return erro("A conta está suspensa.", 403);
  const chave = chaveDoPasse();
  const agora = Date.now();
  const passe = chave && (await temAcessoAtivo(d.userId)) ? assinarPasse(chave, chaveDe(req)!, agora) : null;
  return Response.json({ passe, agora: new Date(agora) }, { headers: { "Cache-Control": "no-store" } });
}
