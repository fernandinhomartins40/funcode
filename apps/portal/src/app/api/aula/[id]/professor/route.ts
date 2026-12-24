import { auth } from "@funcode/auth";
import { abrirMissaoDoSlide, abrirVotacao, comecar, encerrarAula, encerrarVotacao, encontroDaEquipe, estadoDoProfessor, irPara } from "@/server/aula";
import { comVersao, NAO_HA, quemPede } from "@/server/aula-http";
import { erro, lerJson } from "@/server/corpo";
import { atenderPedido, fecharMissao } from "@/server/missao-da-aula";

type Rota = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Rota) {
  const eu = quemPede(await auth(), { equipe: true, chave: "professor", porMinuto: 200 });
  if (eu instanceof Response) return eu;
  const { id } = await params;
  if (!(await encontroDaEquipe(eu, id))) return NAO_HA();
  return comVersao(req, await estadoDoProfessor(id));
}

/** Os comandos da aula. Cada um diz de onde parte, para repetir sem efeito. Responde com o estado novo. */
export async function POST(req: Request, { params }: Rota) {
  const eu = quemPede(await auth(), { equipe: true, chave: "comando", porMinuto: 300 });
  if (eu instanceof Response) return eu;
  const { id } = await params;
  const encontro = await encontroDaEquipe(eu, id);
  if (!encontro) return NAO_HA();
  const c = await lerJson(req);
  if (!c) return erro("Pedido inválido.");
  const sessao = typeof c.sessao === "string" ? c.sessao : "";
  if (c.acao === "comecar") {
    const r = await comecar(encontro, Number(c.semana));
    if (r === "cancelado") return erro("Este encontro foi cancelado.", 409);
    if (r === "sem-slides") return erro("Os slides desta semana ainda não foram carregados.", 409);
  } else if (!sessao) return erro("Pedido inválido.");
  else if (c.acao === "ir") await irPara(id, sessao, Number(c.de), Number(c.para));
  else if (c.acao === "abrir-votacao") await abrirVotacao(id, sessao, Number(c.passo));
  else if (c.acao === "encerrar-votacao") await encerrarVotacao(id, sessao, Number(c.passo));
  else if (c.acao === "abrir-missao") {
    if ((await abrirMissaoDoSlide(id, sessao, Number(c.passo))) === "sem-missao") return erro("Esta missão ainda não foi carregada.", 409);
  } else if (c.acao === "fechar-missao") await fecharMissao(id, sessao);
  else if (c.acao === "atender") await atenderPedido(id, sessao, typeof c.pedido === "string" ? c.pedido : "");
  else if (c.acao === "encerrar") await encerrarAula(id, sessao);
  else return erro("Comando desconhecido.");
  return Response.json(await estadoDoProfessor(id), { headers: { "Cache-Control": "no-store" } });
}
