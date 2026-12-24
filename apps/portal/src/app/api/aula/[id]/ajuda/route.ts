import { auth } from "@funcode/auth";
import { idConvite } from "@funcode/contratos";
import { encontroDoAluno } from "@/server/aula";
import { NAO_HA, quemPede } from "@/server/aula-http";
import { erro, lerJson } from "@/server/corpo";
import { doAluno, missaoDoAluno } from "@/server/missao-da-aula";

/** O pedido de ajuda pelo celular. O passo sai do progresso que o Codey já mandou, não do pedido. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const eu = quemPede(await auth(), { chave: "ajuda", porMinuto: 30 });
  if (eu instanceof Response) return eu;
  const { id } = await params;
  if (!(await encontroDoAluno(eu.id, id))) return NAO_HA();
  const c = await lerJson(req);
  const convite = idConvite.safeParse(c?.missao);
  if (!convite.success || typeof c?.pedir !== "boolean") return erro("Pedido inválido.");
  const passo = (await missaoDoAluno(eu.id, id))?.passo ?? 1;
  const base = { versao: 1, convite: convite.data } as const;
  if (!(await doAluno(eu.id, c.pedir ? { ...base, tipo: "pedir-ajuda", passo } : { ...base, tipo: "cancelar-ajuda" }, id))) return erro("O professor já fechou esta missão.", 409);
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
