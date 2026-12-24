import { auth } from "@funcode/auth";
import { encontroDoAluno, votar } from "@/server/aula";
import { NAO_HA, quemPede } from "@/server/aula-http";
import { erro, lerJson } from "@/server/corpo";

const RECUSA = { "ja-votou": ["Você já votou nesta pergunta.", 409], fechada: ["A votação não está aberta.", 409], invalida: ["Essa opção não existe.", 400] } as const;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const eu = quemPede(await auth(), { chave: "voto", porMinuto: 30 });
  if (eu instanceof Response) return eu;
  const { id } = await params;
  if (!(await encontroDoAluno(eu.id, id))) return NAO_HA();
  const corpo = await lerJson(req);
  if (!corpo || typeof corpo.sessao !== "string") return erro("Pedido inválido.");
  const r = await votar(eu.id, id, corpo.sessao, Number(corpo.passo), Number(corpo.opcao ?? NaN));
  if (r === "ok") return Response.json({ ok: true });
  const [mensagem, status] = RECUSA[r];
  return erro(mensagem, status);
}
