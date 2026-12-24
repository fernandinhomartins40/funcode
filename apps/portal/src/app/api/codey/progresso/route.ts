import { ipDe, permitir } from "@funcode/auth/limite";
import { lerDoCodey, nomeProjeto } from "@funcode/contratos";
import { exigirAparelho, passosFeitos, registrarPasso } from "@/server/aparelhos";
import { erro, lerJson } from "@/server/corpo";

export const dynamic = "force-dynamic";
const semGuardar = { headers: { "Cache-Control": "no-store" } };

/** Quem chama é o Codey, com a chave do aparelho. O aluno é o dono dela. */
async function aparelho(req: Request) {
  if (!permitir(`codey-progresso:${ipDe(req.headers)}`, 1200, 60_000)) return erro("Muitos pedidos. Aguarde um pouco.", 429);
  const d = await exigirAparelho(req);
  if (!d) return erro("Este computador não está conectado à conta.", 401);
  if (d.suspenso) return erro("A conta está suspensa.", 403);
  return d;
}

/** Os passos que o portal já tem. `?projeto=Nome` filtra um projeto. */
export async function GET(req: Request) {
  const d = await aparelho(req);
  if (d instanceof Response) return d;
  const pedido = new URL(req.url).searchParams.get("projeto");
  const projeto = nomeProjeto.optional().safeParse(pedido ?? undefined);
  if (!projeto.success) return erro("Nome de projeto inválido.");
  return Response.json({ agora: new Date(), passos: await passosFeitos(d.userId, projeto.data) }, semGuardar);
}

/**
 * Recebe um `passo-feito`, igual ao da ponte, e confirma. Repetir é seguro.
 * Com 422 o Codey pode esquecer o passo; `agora` serve para perceber um relógio errado.
 */
export async function POST(req: Request) {
  const d = await aparelho(req);
  if (d instanceof Response) return d;
  const lida = lerDoCodey(JSON.stringify(await lerJson(req)));
  if (!lida.ok || lida.mensagem.tipo !== "passo-feito") return erro("Mensagem inválida.");
  const resultado = await registrarPasso(d.userId, lida.mensagem);
  const ok = resultado === "gravado" || resultado === "repetido";
  return Response.json({ resultado, agora: new Date() }, { status: ok ? 200 : 422, ...semGuardar });
}
