import Link from "next/link";
import { MonitorPlay } from "lucide-react";
import { ListaEncontros } from "@/components/lista-encontros";
import { turmaDoProfessor } from "@/server/turmas";

export const metadata = { title: "Encontros" };

export default async function EncontrosDoProfessor({ params }: { params: Promise<{ id: string }> }) {
  const turma = await turmaDoProfessor((await params).id);
  return (
    <section className="painel">
      <h2 className="titulo-painel">Encontros</h2>
      <p className="mb-4 text-sm text-fraco">Para remarcar ou cancelar, fale com o administrador.</p>
      {turma.encontros.length === 0 ? (
        <p className="text-suave">As datas ainda não foram marcadas.</p>
      ) : (
        <ListaEncontros
          encontros={turma.encontros}
          selo={(e) => (e.presencas.length ? <span className="selo">Chamada feita</span> : null)}
          acao={(e) =>
            e.canceladoEm ? null : (
              <Link href={`/professor/aula/${e.id}`} className="btn-secundario mt-2 min-h-[40px] px-4 text-sm">
                <MonitorPlay aria-hidden="true" className="h-4 w-4" /> Aula no telão
              </Link>
            )
          }
        />
      )}
    </section>
  );
}
