import { Casca } from "@/components/casca";
import { exigirInstrutor } from "@/server/guardas";

export default async function AreaDoProfessor({ children }: { children: React.ReactNode }) {
  const usuario = await exigirInstrutor();
  return (
    <Casca usuario={usuario} menu={[{ href: "/professor", rotulo: "Minhas turmas" }]}>
      {children}
    </Casca>
  );
}
