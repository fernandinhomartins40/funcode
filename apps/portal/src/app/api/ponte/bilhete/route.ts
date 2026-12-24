import { auth } from "@funcode/auth";
import { permitir } from "@funcode/auth/limite";
import { PROTOCOLO_TELA } from "@funcode/contratos";
import { criarBilhete } from "@/server/aparelhos";
import { enderecoDaPonte } from "@/server/configuracao";
import { erro, lerJson } from "@/server/corpo";

/** A tela troca a sessão por um bilhete de uso único. Ela nunca vê a chave de aparelho nenhum. */
export async function POST(req: Request) {
  const sessao = await auth();
  if (!sessao?.user) return erro("Entre na sua conta.", 401);
  const { id, sessaoId, situacao, precisaTrocarSenha } = sessao.user;
  if (situacao === "SUSPENSO" || precisaTrocarSenha) return erro("Sua conta não pode usar esta função agora.", 403);
  const ponte = enderecoDaPonte();
  if (!ponte) return erro("Esta função ainda não está ligada.", 503);
  // O corpo em JSON impede que um formulário de outro site peça por aqui.
  if (!(await lerJson(req))) return erro("Pedido inválido.");
  if (!permitir(`bilhete:${id}`, 30, 60_000)) return erro("Muitos pedidos. Aguarde um minuto.", 429);
  const bilhete = await criarBilhete(sessaoId);
  return Response.json({ url: `${ponte}/tela`, protocolos: [PROTOCOLO_TELA, `bilhete.${bilhete}`] }, { headers: { "Cache-Control": "no-store" } });
}
