import { auth } from "@funcode/auth";
import { encontroDaEquipe, estadoDoTelao } from "@/server/aula";
import { comVersao, NAO_HA, quemPede } from "@/server/aula-http";

/** O que o telão pergunta. Sem anotações do professor e sem a resposta de votação aberta. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const eu = quemPede(await auth(), { equipe: true, chave: "telao", porMinuto: 200 });
  if (eu instanceof Response) return eu;
  const { id } = await params;
  if (!(await encontroDaEquipe(eu, id))) return NAO_HA();
  return comVersao(req, await estadoDoTelao(id));
}
