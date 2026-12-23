import { Avatar, Barra } from "./pecas";
import { dataCurta, faixaHoraria } from "@/lib/datas";
import { contagem, hoje, plural } from "@/lib/texto";
import type { Turma } from "@/server/turmas";

/** Quatro números da turma, para admin e professor. `naFila` é só do admin. */
export function ResumoTurma({ turma, naFila = 0 }: { turma: Turma; naFila?: number }) {
  const validos = turma.encontros.filter((e) => !e.canceladoEm);
  const passados = validos.filter((e) => e.data < hoje()).length;
  const proximo = validos.filter((e) => e.data >= hoje()).sort((a, b) => a.data.getTime() - b.data.getTime())[0];
  const marcas = validos.flatMap((e) => e.presencas);
  const presentes = marcas.filter((p) => p.situacao === "PRESENTE").length;
  const itens = [
    {
      rotulo: "Alunos",
      valor: String(turma.membros.length),
      contexto: (turma.vagas ? `de ${plural(turma.vagas, "vaga", "vagas")}` : "Sem limite de vagas") + (naFila ? `, ${naFila} na fila` : ""),
      barra: turma.vagas ? [turma.membros.length, turma.vagas] : null,
    },
    { rotulo: "Encontros realizados", valor: String(passados), contexto: `de ${plural(validos.length, "marcado", "marcados")}`, barra: validos.length ? [passados, validos.length] : null },
    {
      rotulo: "Presença",
      valor: marcas.length ? `${Math.round((presentes / marcas.length) * 100)}%` : "0",
      contexto: marcas.length ? `em ${plural(marcas.length, "marcação", "marcações")}` : "Nenhuma chamada ainda",
      barra: marcas.length ? [presentes, marcas.length] : null,
    },
    {
      rotulo: "Próximo encontro",
      valor: proximo ? dataCurta(proximo.data).slice(0, 5) : "Sem data",
      contexto: proximo ? [contagem(proximo.data), faixaHoraria(proximo.horaInicio, proximo.horaFim)].filter(Boolean).join(", ") : "Gere ou adicione encontros",
      barra: null,
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {itens.map((i) => (
        <div key={i.rotulo} className="painel !p-4">
          <dt className="text-sm font-semibold text-suave">{i.rotulo}</dt>
          <dd className="mt-1 font-titulo text-[28px] font-extrabold leading-none">{i.valor}</dd>
          <dd className="mt-1.5 text-[13px] text-fraco">{i.contexto}</dd>
          {i.barra && <dd className="mt-3"><Barra valor={i.barra[0]!} total={i.barra[1]!} rotulo={i.rotulo} className="h-1.5" /></dd>}
        </div>
      ))}
    </dl>
  );
}

/** Presença de cada aluno, contando só os encontros que valem. */
export function PresencaPorAluno({ turma }: { turma: Turma }) {
  const marcas = turma.encontros.filter((e) => !e.canceladoEm).flatMap((e) => e.presencas);
  return (
    <ul className="lista">
      {turma.membros.map((m) => {
        const dele = marcas.filter((p) => p.userId === m.user.id);
        const faltas = dele.filter((p) => p.situacao === "FALTA").length;
        return (
          <li key={m.id} className="flex items-center gap-3 text-sm">
            <Avatar nome={m.user.nome} />
            <span className="flex-1 font-semibold">{m.user.nome}</span>
            <span className={faltas > 1 ? "selo-alerta" : "selo"}>{dele.length ? `${dele.filter((p) => p.situacao === "PRESENTE").length} de ${dele.length}` : "Sem chamada"}</span>
          </li>
        );
      })}
    </ul>
  );
}
