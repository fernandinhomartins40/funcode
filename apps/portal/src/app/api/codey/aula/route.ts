import { ipDe, permitir } from "@funcode/auth/limite";
import { doCodeyParaAula } from "@funcode/contratos";
import { exigirAparelho } from "@/server/aparelhos";
import { comVersao } from "@/server/aula-http";
import { erro, lerJson } from "@/server/corpo";
import { aulaDoCodey, doAluno } from "@/server/missao-da-aula";

export const dynamic = "force-dynamic";

/** Quem chama é o Codey, com a chave do aparelho. O limite por computador vem depois: a sala inteira tem o mesmo IP. */
async function aparelho(req: Request) {
  if (!permitir(`codey-aula:${ipDe(req.headers)}`, 3000, 60_000)) return erro("Muitos pedidos. Aguarde um pouco.", 429);
  const d = await exigirAparelho(req);
  if (!d) return erro("Este computador não está conectado à conta.", 401);
  if (d.suspenso || d.senhaProvisoria) return erro("Sua conta não pode usar esta função agora.", 403);
  if (!permitir(`codey-aula:${d.id}`, 90, 60_000)) return erro("Muitos pedidos. Aguarde um pouco.", 429);
  return d;
}

/** A missão aberta na aula da pessoa, se houver. */
export async function GET(req: Request) {
  const d = await aparelho(req);
  if (d instanceof Response) return d;
  return comVersao(req, await aulaDoCodey(d.userId));
}

/** A resposta ao convite e a ajuda. Repetir é seguro. 404: não vale mais, ou nunca valeu. Responde com o estado novo. */
export async function POST(req: Request) {
  const d = await aparelho(req);
  if (d instanceof Response) return d;
  const lido = doCodeyParaAula.safeParse(await lerJson(req));
  if (!lido.success) return erro("Mensagem inválida.");
  if (!(await doAluno(d.userId, lido.data))) return erro("Esta missão não está mais aberta.", 404);
  return Response.json(await aulaDoCodey(d.userId), { headers: { "Cache-Control": "no-store" } });
}
