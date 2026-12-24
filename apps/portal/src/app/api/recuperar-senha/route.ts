import { ipDe, permitir } from "@funcode/auth/limite";
import { pedirRecuperacao } from "@funcode/auth/recuperacao";
import { emailLigado } from "@/server/configuracao";
import { erro, lerJson } from "@/server/corpo";

/** Responde sempre igual, exista a conta ou não. */
export async function POST(req: Request) {
  // Sem envio configurado o link não chegaria a ninguém: nem cria o token.
  if (!emailLigado()) return erro("O portal ainda não envia e-mail. Peça uma senha provisória à equipe do Fun Code.", 503);
  const corpo = await lerJson(req);
  const email = String(corpo?.email ?? "").toLowerCase().trim();
  if (!email) return erro("Informe o seu e-mail.");
  const ip = ipDe(req.headers);
  if (!permitir(`recuperar:${ip}`, 10, 60 * 60_000) || !permitir(`recuperar:${email}`, 3, 60 * 60_000)) {
    return erro("Muitos pedidos. Aguarde um pouco.", 429);
  }
  // O endereço do link vem da configuração, nunca do cabeçalho Host da requisição.
  const baseUrl = process.env.PUBLIC_APP_URL || "http://localhost:3000";
  // Sem esperar: o tempo de resposta não pode dizer se a conta existe.
  void pedirRecuperacao(email, { baseUrl, ip, userAgent: req.headers.get("user-agent") }).catch((e) =>
    console.error("Falha na recuperação de senha:", e instanceof Error ? e.message : e),
  );
  return Response.json({ ok: true });
}
