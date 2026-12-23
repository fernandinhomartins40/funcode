import { Casca } from "@/components/casca";
import { exigirAdmin } from "@/server/guardas";

const MENU = [
  { href: "/admin", rotulo: "Visão geral" },
  { href: "/admin/alunos", rotulo: "Pessoas" },
  { href: "/admin/turmas", rotulo: "Turmas" },
  { href: "/admin/avisos", rotulo: "Avisos" },
  { href: "/admin/auditoria", rotulo: "Histórico" },
];

export default async function AreaDoAdmin({ children }: { children: React.ReactNode }) {
  const usuario = await exigirAdmin();
  return (
    <Casca usuario={usuario} menu={MENU}>
      {children}
    </Casca>
  );
}
