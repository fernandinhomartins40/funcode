import Link from "next/link";
import { Aviso } from "@/components/aviso";
import { exigirInstrutor } from "@/server/guardas";
import { listarTurmas } from "@/server/turmas";

export const metadata = { title: "Professor" };

export default async function InicioDoProfessor({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const eu = await exigirInstrutor();
  const turmas = await listarTurmas(eu.id);
  return (
    <div className="space-y-4">
      {(await searchParams).erro && <Aviso>Sua conta não tem acesso àquela área.</Aviso>}
      <h1 className="titulo-pagina">Minhas turmas</h1>
      {turmas.length === 0 && <p className="card">Nenhuma turma está sob a sua responsabilidade.</p>}
      {turmas.map((t) => (
        <Link key={t.id} href={`/professor/turmas/${t.id}`} className="card block">
          <strong>{t.nome}</strong>
          <span className="block text-tinta-clara">{t._count.membros} aluno(s) · {t._count.encontros} encontro(s)</span>
        </Link>
      ))}
    </div>
  );
}
