import { ipDe, permitir } from "@funcode/auth/limite";
import { exercicioFeito } from "@funcode/contratos";
import { exigirAparelho } from "@/server/aparelhos";
import { erro, lerJson } from "@/server/corpo";
import { resolvidosDe, responderDoCodey } from "@/server/exercicios";

export const dynamic = "force-dynamic";
const semGuardar = { headers: { "Cache-Control": "no-store" } };

/** Quem chama é o Codey, com a chave do aparelho. O aluno é o dono dela. */
async function aparelho(req: Request) {
  if (!permitir(`codey-exercicios:${ipDe(req.headers)}`, 1200, 60_000)) return erro("Muitos pedidos. Aguarde um pouco.", 429);
  const d = await exigirAparelho(req);
  if (!d) return erro("Este computador não está conectado à conta.", 401);
  if (d.suspenso) return erro("A conta está suspensa.", 403);
  return d;
}

/** O que a conta já resolveu, no site ou em outro computador. */
export async function GET(req: Request) {
  const d = await aparelho(req);
  if (d instanceof Response) return d;
  return Response.json({ resolvidos: await resolvidosDe(d.userId) }, semGuardar);
}

/**
 * Um exercício resolvido no Codey. O servidor corrige de novo. Repetir é seguro.
 * 200 e 422: o Codey pode esquecer. 409: o portal ainda não tem esta versão, ou a conta não tem acesso: tentar depois.
 */
export async function POST(req: Request) {
  const d = await aparelho(req);
  if (d instanceof Response) return d;
  const lido = exercicioFeito.safeParse(await lerJson(req));
  if (!lido.success) return erro("Mensagem inválida.");
  const resultado = await responderDoCodey(d.userId, lido.data);
  const status = resultado === "gravado" || resultado === "repetido" ? 200 : resultado === "resposta-errada" || resultado === "versao-antiga" ? 422 : 409;
  return Response.json({ resultado }, { status, ...semGuardar });
}
