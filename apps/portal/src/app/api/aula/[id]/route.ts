import { auth } from "@funcode/auth";
import { encontroDoAluno, estadoDoAluno } from "@/server/aula";
import { comVersao, NAO_HA, quemPede } from "@/server/aula-http";

/** O que o celular pergunta a cada 3 segundos. `?passo=` traz um slide anterior. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const eu = quemPede(await auth());
  if (eu instanceof Response) return eu;
  const { id } = await params;
  if (!(await encontroDoAluno(eu.id, id))) return NAO_HA();
  const passo = Number(new URL(req.url).searchParams.get("passo"));
  return comVersao(req, await estadoDoAluno(eu.id, id, passo || undefined));
}
