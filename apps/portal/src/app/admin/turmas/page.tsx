import Link from "next/link";
import { exigirAdmin } from "@/server/guardas";
import { listarTurmas } from "@/server/turmas";

export const metadata = { title: "Turmas" };

export default async function Turmas() {
  await exigirAdmin();
  const turmas = await listarTurmas();
  return (
    <div className="space-y-4">
      <h1 className="titulo-pagina">Turmas</h1>
      <Link href="/admin/turmas/nova" className="btn-primario">Nova turma</Link>
      {turmas.length === 0 && <p className="card">Nenhuma turma ainda.</p>}
      {turmas.map((t) => (
        <Link key={t.id} href={`/admin/turmas/${t.id}`} className="card block">
          <strong>{t.nome}</strong> <span className="selo-cinza">{t.situacao.replaceAll("_", " ").toLowerCase()}</span>
          <span className="block text-tinta-clara">
            {t.course.titulo} · {t._count.membros}
            {t.vagas ? `/${t.vagas}` : ""} aluno(s) · {t._count.encontros} encontro(s) · {t.instrutor?.nome ?? "sem instrutor"}
          </span>
        </Link>
      ))}
    </div>
  );
}
