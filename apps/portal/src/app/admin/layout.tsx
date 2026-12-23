import { Casca } from "@/components/casca";
import { exigirAdmin } from "@/server/guardas";

export default async function AreaDoAdmin({ children }: { children: React.ReactNode }) {
  const usuario = await exigirAdmin();
  return (
    <Casca
      usuario={usuario}
      area="/admin"
      menu={[
        { href: "/admin", rotulo: "Visão geral", curto: "Geral", icone: "painel" },
        { href: "/admin/alunos", rotulo: "Pessoas", icone: "pessoas" },
        { href: "/admin/turmas", rotulo: "Turmas", icone: "turmas" },
        { href: "/admin/avisos", rotulo: "Avisos", icone: "avisos" },
        { href: "/admin/auditoria", rotulo: "Histórico", icone: "historico" },
      ]}
    >
      {children}
    </Casca>
  );
}
