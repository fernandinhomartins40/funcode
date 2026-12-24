import { prisma } from "@funcode/db";
import { Casca } from "@/components/casca";
import { enderecoDaPonte } from "@/server/configuracao";
import { exigirSessao } from "@/server/guardas";

export default async function AreaDoAluno({ children }: { children: React.ReactNode }) {
  const usuario = await exigirSessao();
  const novos = await prisma.notification.count({ where: { userId: usuario.id, lidoEm: null } });
  return (
    <Casca
      usuario={usuario}
      area="/app"
      menu={[
        { href: "/app", rotulo: "Início", icone: "inicio" },
        { href: "/app/trilha", rotulo: "Trilha", icone: "trilha" },
        { href: "/app/turma", rotulo: "Turma", icone: "turma" },
        // No celular a barra de baixo já está cheia: lá se chega pelo Início e pelo Perfil.
        ...(enderecoDaPonte() ? [{ href: "/app/acompanhar", rotulo: "Acompanhar", icone: "acompanhar" as const, soLateral: true }] : []),
        { href: "/app/notificacoes", rotulo: "Avisos", icone: "avisos", contador: novos },
        { href: "/app/perfil", rotulo: "Perfil", icone: "perfil" },
      ]}
    >
      {children}
    </Casca>
  );
}
