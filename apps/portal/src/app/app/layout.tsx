import { Casca } from "@/components/casca";
import { exigirSessao } from "@/server/guardas";

const MENU = [
  { href: "/app", rotulo: "Início" },
  { href: "/app/trilha", rotulo: "Trilha" },
  { href: "/app/turma", rotulo: "Turma" },
  { href: "/app/notificacoes", rotulo: "Avisos" },
  { href: "/app/perfil", rotulo: "Perfil" },
];

export default async function AreaDoAluno({ children }: { children: React.ReactNode }) {
  const usuario = await exigirSessao();
  return (
    <Casca usuario={usuario} menu={MENU}>
      {children}
    </Casca>
  );
}
