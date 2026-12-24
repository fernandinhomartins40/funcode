import { ipDe, permitir } from "@funcode/auth/limite";
import { pedidoDePareamento } from "@funcode/contratos";
import { abrirPareamento, chaveDe, revogarPelaChave, situacaoDoPareamento } from "@/server/aparelhos";
import { enderecoDaPonte } from "@/server/configuracao";
import { erro, lerJson } from "@/server/corpo";

export const dynamic = "force-dynamic";
const semGuardar = { headers: { "Cache-Control": "no-store" } };
const limite = (req: Request, acao: string, maximo: number, janelaMs: number) => permitir(`codey-${acao}:${ipDe(req.headers)}`, maximo, janelaMs);

/** O Codey, ainda sem dono, pede o código de 8 letras. Manda o nome do PC e só o resumo da chave. */
export async function POST(req: Request) {
  if (!enderecoDaPonte()) return erro("A ligação com o portal ainda não está disponível.", 503);
  if (!limite(req, "codigo", 60, 15 * 60_000)) return erro("Muitos pedidos. Aguarde alguns minutos.", 429);
  const pedido = pedidoDePareamento.safeParse(await lerJson(req));
  if (!pedido.success) return erro("Pedido inválido.");
  const aberto = await abrirPareamento(pedido.data.nomePc, pedido.data.chaveHash);
  return aberto ? Response.json(aberto, { status: 201, ...semGuardar }) : erro("Não deu para criar o código. Tente com uma chave nova.", 409);
}

/** O Codey pergunta se o aluno já digitou o código. */
export async function GET(req: Request) {
  if (!limite(req, "espera", 1200, 60_000)) return erro("Muitos pedidos. Aguarde um pouco.", 429);
  const chave = chaveDe(req);
  if (!chave) return erro("Falta a chave do aparelho.", 401);
  return Response.json(await situacaoDoPareamento(chave), semGuardar);
}

/** O aluno desconectou pelo próprio PC. A chave deixa de valer. */
export async function DELETE(req: Request) {
  if (!limite(req, "sair", 60, 60_000)) return erro("Muitos pedidos. Aguarde um pouco.", 429);
  const chave = chaveDe(req);
  if (!chave) return erro("Falta a chave do aparelho.", 401);
  await revogarPelaChave(chave);
  return Response.json({ ok: true }, semGuardar);
}
