import Link from "next/link";
import { Chamar } from "@/components/chamar";
import { Fila } from "@/components/fila";
import { plural } from "@/lib/texto";
import { chamarDaFila } from "@/server/acoes-turmas";
import { chaveDaCidade, fila, turmaDoAdmin, type NaFila } from "@/server/turmas";

export const metadata = { title: "Lista de espera" };

export default async function EsperaDaTurma({ params }: { params: Promise<{ id: string }> }) {
  const turma = await turmaDoAdmin((await params).id);
  const cidade = chaveDaCidade(turma);
  const [daTurma, daCidade] = await Promise.all([fila(turma.id), cidade ? fila(cidade) : Promise.resolve([] as NaFila[])]);
  const membros = new Set(turma.membros.map((m) => m.userId));
  const proximo = (lista: NaFila[]) => {
    const p = lista.find((i) => i.user?.situacao === "ATIVO" && !membros.has(i.userId!));
    return p?.user!.nome ?? null;
  };
  const livres = turma.vagas === null ? null : Math.max(0, turma.vagas - turma.membros.length - turma._count.inscricoes);
  const fechada = turma.situacao === "CANCELADA" || turma.situacao === "CONCLUIDA";
  const impedimento = fechada
    ? `Turma ${turma.situacao === "CANCELADA" ? "cancelada" : "concluída"}: não recebe mais alunos.`
    : livres === 0
      ? (turma._count.inscricoes ? `Sem vaga: ${plural(turma._count.inscricoes, "está guardada", "estão guardadas")} para quem está pagando. ` : "Sem vaga. ") + "Quando alguém sair ou as vagas aumentarem, o botão de chamar aparece aqui."
      : null;

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        <section className="painel space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="titulo-painel">Fila desta turma</h2>
            {!fechada && <span className={livres === 0 ? "selo" : "selo-lima"}>{livres === null ? "Sem limite de vagas" : livres === 0 ? "Turma lotada" : plural(livres, "vaga livre", "vagas livres")}</span>}
          </div>
          <Chamar acao={chamarDaFila} cohortId={turma.id} fila={turma.id} proximo={proximo(daTurma)} impedimento={daTurma.length ? impedimento : null} />
          {daTurma.length ? (
            <Fila pessoas={daTurma} />
          ) : (
            <p className="text-suave">
              Ninguém esperando. {turma.situacao === "INSCRICOES_ABERTAS" ? "Quando a turma lotar, o aluno entra na fila pela tela Turma do portal." : "A fila só recebe gente enquanto a turma está com inscrições abertas."}
            </p>
          )}
        </section>

        {daCidade.length > 0 && (
          <section className="painel space-y-4">
            <div>
              <h2 className="titulo-painel">Esperando uma turma em {turma.cidade}</h2>
              <p className="text-sm text-fraco">Pediram quando a cidade ainda não tinha turma aberta.</p>
            </div>
            <Chamar acao={chamarDaFila} cohortId={turma.id} fila={cidade!} proximo={proximo(daCidade)} impedimento={impedimento} />
            <Fila pessoas={daCidade} />
          </section>
        )}
      </div>

      <section className="painel">
        <h2 className="titulo-painel mb-3">Como a fila funciona</h2>
        <ul className="grid gap-3 text-sm text-suave">
          {[
            "A ordem é a de chegada, e cada pessoa tem um lugar só. Quem já pagou vem primeiro.",
            "Chamar coloca o primeiro na turma e manda o aviso no portal e, se houver envio configurado, por e-mail.",
            "Ninguém entra sozinho: é sempre a equipe que chama.",
            "A pessoa vê a própria posição, nunca os nomes dos outros.",
          ].map((t) => (
            <li key={t} className="flex gap-2.5">
              <span aria-hidden="true" className="porta mt-1.5 h-2.5 w-2 shrink-0 bg-lima" />
              {t}
            </li>
          ))}
        </ul>
        <Link href="/admin/turmas/espera" className="link mt-3 text-sm">Ver todas as filas</Link>
      </section>
    </div>
  );
}
