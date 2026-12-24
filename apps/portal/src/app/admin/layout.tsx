import { Casca } from "@/components/casca";
import { compraLigada } from "@/server/configuracao";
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
        // Com a compra desligada o item some; a página continua no endereço dela.
        ...(compraLigada() ? [{ href: "/admin/inscricoes", rotulo: "Inscrições", curto: "Inscrições", icone: "inscricoes" as const }] : []),
        { href: "/admin/curso", rotulo: "Curso", icone: "trilha" },
        { href: "/admin/avisos", rotulo: "Avisos", icone: "avisos" },
      ]}
    >
      {children}
    </Casca>
  );
}
