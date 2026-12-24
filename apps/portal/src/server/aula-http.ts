import { createHash } from "node:crypto";
import type { Session } from "next-auth";
import { permitir } from "@funcode/auth/limite";
import { papelAtivo, temPermissao } from "@funcode/auth/permissao";
import { erro } from "./corpo";

// O que as rotas da aula têm em comum. Quem não pode recebe sempre a mesma recusa, exista a aula ou não.

export const NAO_HA = () => erro("Aula não encontrada.", 404);

/** A pessoa da sessão, ou a recusa pronta. O limite é por pessoa: a sala inteira sai pelo mesmo endereço. */
export function quemPede(sessao: Session | null, { equipe = false, chave = "aula", porMinuto = 150 } = {}): Session["user"] | Response {
  if (!sessao?.user) return erro("Entre na sua conta.", 401);
  const u = sessao.user;
  if (u.precisaTrocarSenha || (!equipe && u.situacao === "SUSPENSO")) return erro("Sua conta não pode usar esta função agora.", 403);
  if (equipe && !temPermissao(papelAtivo(u), "INSTRUTOR")) return NAO_HA();
  if (!permitir(`${chave}:${u.id}`, porMinuto, 60_000)) return erro("Muitos pedidos. Aguarde um minuto.", 429);
  return u;
}

/** JSON com marca de versão: igual à que a tela já tem, responde 304 sem corpo. */
export function comVersao(req: Request, dados: unknown): Response {
  const corpo = JSON.stringify(dados);
  const etag = `"${createHash("sha1").update(corpo).digest("base64url")}"`;
  const headers = { ETag: etag, "Cache-Control": "private, no-store" };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(corpo, { headers: { ...headers, "Content-Type": "application/json" } });
}
