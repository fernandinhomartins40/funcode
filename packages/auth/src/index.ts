import NextAuth, { type DefaultSession, type Session } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { prisma, type Papel, type SituacaoConta } from "@funcode/db";
import { conferirSenha, gerarHashSenha } from "./senha";
import { ipDe, liberar, permitir } from "./limite";
import { sessaoValida } from "./sessao";

/**
 * Entrada por e-mail e senha.
 *
 * O cookie é um JWT que só aponta para uma linha de `Session`. A cada uso a linha é conferida no banco:
 * sair, trocar a senha ou mudar o papel valem na hora, mesmo para um cookie copiado.
 */

declare module "next-auth" {
  interface Session {
    user: { id: string; nome: string; papel: Papel; situacao: SituacaoConta; sessaoId: string; precisaTrocarSenha: boolean } & DefaultSession["user"];
  }
  interface User {
    manterConectado?: boolean;
  }
}

const LONGA_S = 30 * 24 * 60 * 60;
const CURTA_S = 12 * 60 * 60;
const JANELA_MS = 15 * 60_000;

// Comparado quando o e-mail não existe, para o tempo de resposta não revelar quem tem conta.
let hashFalso: Promise<string> | undefined;

const nextAuth = NextAuth({
  session: { strategy: "jwt", maxAge: LONGA_S },
  trustHost: true,
  secret: process.env.AUTH_SECRET,
  pages: { signIn: "/entrar", error: "/entrar" },
  providers: [
    Credentials({
      credentials: { email: {}, senha: {}, manterConectado: {} },
      async authorize(credenciais, requisicao) {
        const email = String(credenciais?.email ?? "").toLowerCase().trim();
        const senha = String(credenciais?.senha ?? "");
        if (!email || !senha) return null;

        const ip = ipDe(requisicao.headers);
        const chave = `entrar:${ip}:${email}`;
        if (!permitir(`entrar:${ip}`, 100, JANELA_MS) || !permitir(chave, 10, JANELA_MS)) return null;

        const usuario = await prisma.user.findUnique({ where: { email } });
        const confere = await conferirSenha(senha, usuario?.senhaHash ?? (await (hashFalso ??= gerarHashSenha("sem conta"))));
        if (!usuario || !confere) return null;

        liberar(chave);
        await prisma.user.update({ where: { id: usuario.id }, data: { ultimoAcessoEm: new Date() } });
        return { id: usuario.id, manterConectado: String(credenciais?.manterConectado) === "true" };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) {
        const duracao = user.manterConectado ? LONGA_S : CURTA_S;
        const [, sessao] = await prisma.$transaction([
          prisma.session.deleteMany({ where: { userId: user.id, expiraEm: { lt: new Date() } } }),
          prisma.session.create({ data: { userId: user.id, expiraEm: new Date(Date.now() + duracao * 1000) } }),
        ]);
        return { sub: user.id, sid: sessao.id };
      }
      return token;
    },
    async session({ session, token }) {
      const sid = typeof token.sid === "string" ? token.sid : "";
      const linha = sid
        ? await prisma.session.findFirst({
            where: { id: sid, userId: token.sub, expiraEm: { gt: new Date() } },
            select: { user: { select: { id: true, nome: true, email: true, papel: true, situacao: true, precisaTrocarSenha: true } } },
          })
        : null;
      // Sem linha no banco não há usuário: as guardas tratam como quem não entrou. O `user` vai escrito porque o
      // next-auth põe o conteúdo do cookie no lugar quando a resposta não traz nenhum.
      if (!linha) return { expires: session.expires, user: undefined } as unknown as typeof session;
      const u = linha.user;
      session.user = {
        ...session.user,
        id: u.id,
        name: u.nome,
        nome: u.nome,
        email: u.email,
        papel: u.papel,
        situacao: u.situacao,
        sessaoId: sid,
        precisaTrocarSenha: u.precisaTrocarSenha,
      };
      return session;
    },
  },
  events: {
    async signOut(mensagem) {
      const sid = "token" in mensagem ? mensagem.token?.sid : undefined;
      if (typeof sid === "string") await prisma.session.deleteMany({ where: { id: sid } });
    },
  },
});
export const { handlers, signIn, signOut } = nextAuth;

/** Quem está entrando, ou `null`. Sessão sem usuário de verdade nunca sai daqui: `sessao.user.id` sempre existe. */
export async function auth(): Promise<Session | null> {
  const sessao = await nextAuth.auth();
  return sessaoValida(sessao) ? sessao : null;
}
