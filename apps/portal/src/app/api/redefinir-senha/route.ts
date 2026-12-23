import { ipDe, permitir } from "@funcode/auth/limite";
import { redefinirSenha } from "@funcode/auth/recuperacao";
import { erro, lerJson } from "@/server/corpo";

export async function POST(req: Request) {
  if (!permitir(`redefinir:${ipDe(req.headers)}`, 20, 60 * 60_000)) return erro("Muitas tentativas. Aguarde um pouco.", 429);
  const corpo = await lerJson(req);
  const resultado = await redefinirSenha(String(corpo?.token ?? ""), String(corpo?.senha ?? ""));
  return resultado.ok ? Response.json({ ok: true }) : erro(resultado.erro);
}
