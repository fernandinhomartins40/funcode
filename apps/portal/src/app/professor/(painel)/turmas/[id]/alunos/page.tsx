import { Avatar } from "@/components/pecas";
import { plural } from "@/lib/texto";
import { turmaDoProfessor } from "@/server/turmas";

export const metadata = { title: "Alunos" };

export default async function AlunosDoProfessor({ params }: { params: Promise<{ id: string }> }) {
  const turma = await turmaDoProfessor((await params).id);
  const marcas = turma.encontros.filter((e) => !e.canceladoEm).flatMap((e) => e.presencas);
  return (
    <section aria-label="Alunos da turma" className="painel !p-3 sm:!p-4">
      <h2 className="titulo-painel px-2 pb-2 pt-1">{turma.membros.length ? plural(turma.membros.length, "aluno na turma", "alunos na turma") : "Ninguém na turma ainda"}</h2>
      {turma.membros.length > 0 && (
        <table className="tabela">
          <thead><tr><th>Aluno</th><th>Telefone</th><th>Presenças</th><th>Faltas</th><th>Justificadas</th></tr></thead>
          <tbody>
            {turma.membros.map((m) => {
              const dele = marcas.filter((p) => p.userId === m.userId);
              const de = (s: string) => dele.filter((p) => p.situacao === s).length;
              return (
                <tr key={m.id}>
                  <td>
                    <span className="flex items-center gap-3">
                      <Avatar nome={m.user.nome} />
                      <span className="font-semibold">{m.user.nome}</span>
                    </span>
                  </td>
                  <td data-l="Telefone">{m.user.telefone ?? <span className="text-fraco">Não informado</span>}</td>
                  <td data-l="Presenças" className="tabular-nums">{de("PRESENTE")}</td>
                  <td data-l="Faltas" className={`tabular-nums ${de("FALTA") > 1 ? "font-bold text-alerta" : ""}`}>{de("FALTA")}</td>
                  <td data-l="Justificadas" className="tabular-nums">{de("JUSTIFICADA")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
