import Link from "next/link";
import { Check, ChevronDown, Lock, Play } from "lucide-react";
import { Jornada } from "@/components/jornada";
import { Cabecalho, Vazio } from "@/components/pecas";
import { Rico } from "@/components/rico";
import { plural } from "@/lib/texto";
import { painelDoAluno, type Semana } from "@/server/aluno";
import { exigirSessao } from "@/server/guardas";

export const metadata = { title: "Trilha" };

export default async function Trilha() {
  const eu = await exigirSessao();
  const { situacao, semanas, proxima, total, feitas, curso } = await painelDoAluno(eu.id);
  const extras = curso?.modulos.filter((m) => m.extra) ?? [];
  // Sem lição, a semana fica fechada: mostra o que vem, sem nada para abrir.
  const publicadas = semanas.filter((s) => s.modulo?.licoes.length);
  const faltando = semanas.filter((s) => !s.modulo?.licoes.length);

  return (
    <div className="space-y-5">
      <Cabecalho titulo="Trilha" apoio={total ? `${feitas} de ${plural(total, "lição concluída", "lições concluídas")}` : `${semanas.length} semanas de curso`}>
        {proxima && (
          <Link href={`/app/licao/${proxima.id}`} className="btn-primario">
            <Play aria-hidden="true" className="h-4 w-4" /> Continuar
          </Link>
        )}
      </Cabecalho>

      <section aria-label="Progresso" className="painel">
        <Jornada semanas={semanas} emTrilha />
      </section>

      {situacao === "sem-acesso" && (
        <Vazio titulo="Seu acesso ainda não foi liberado" imagem="pensativo">
          <p>Falta a equipe do Fun Code liberar o curso para a sua conta. As lições aparecem aqui depois disso.</p>
        </Vazio>
      )}
      {situacao === "suspenso" && (
        <Vazio titulo="Seu acesso está suspenso" imagem="pensativo">
          <p>Seu progresso continua guardado. Fale com a equipe do Fun Code para reativar.</p>
        </Vazio>
      )}
      {situacao === "sem-conteudo" && publicadas.length === 0 && (
        <Vazio titulo="As aulas ainda não foram publicadas" imagem="programando">
          <p>Assim que a primeira semana sair, ela aparece nesta página.</p>
        </Vazio>
      )}
      {situacao === "concluido" && (
        <Vazio titulo="Tudo concluído por aqui" imagem="comemorando">
          <p>Você terminou todas as lições publicadas. Pode rever qualquer uma abaixo.</p>
        </Vazio>
      )}

      {publicadas.map((s) => (
        <SecaoSemana key={s.numero} semana={s} proximaId={proxima?.id} />
      ))}

      {faltando.length > 0 && faltando.some((s) => s.modulo) && (
        <section aria-labelledby="depois" className="space-y-3 pt-3">
          <h2 id="depois" className="text-xl font-extrabold">Ainda por vir</h2>
          <ul className="grid items-start gap-3 md:grid-cols-2">
            {faltando.map((s) => (
              <li key={s.numero} id={`semana-${s.numero}`} className="painel !p-4">
                <div className="flex gap-3.5">
                  <span aria-hidden="true" className="porta grid h-14 w-11 shrink-0 place-items-center bg-alto font-titulo text-lg font-extrabold text-fraco">
                    {s.numero}
                  </span>
                  <div className="flex-1">
                    <p className="flex items-center gap-1.5 text-[13px] text-fraco">
                      <Lock aria-hidden="true" className="h-3.5 w-3.5" /> Semana {s.numero}, ainda fechada
                    </p>
                    <h3 className="font-bold leading-snug">{s.modulo?.titulo ?? "Em preparo"}</h3>
                    {s.modulo?.projeto && (
                      <p className="mt-1 text-sm text-suave">
                        Projeto: <Rico>{s.modulo.projeto}</Rico>
                      </p>
                    )}
                  </div>
                </div>
                {s.modulo && <Objetivos itens={s.modulo.objetivos} />}
              </li>
            ))}
          </ul>
        </section>
      )}

      {extras.map((m) => (
        <section key={m.id} className="painel">
          <h2 className="titulo-painel flex flex-wrap items-center gap-2">
            {m.titulo} <span className="selo">Módulo à parte</span>
          </h2>
          {m.liberado ? <Licoes licoes={m.licoes} proximaId={proxima?.id} /> : <p className="mt-2 text-sm text-fraco">Não faz parte do seu acesso.</p>}
        </section>
      ))}
    </div>
  );
}

function SecaoSemana({ semana: s, proximaId }: { semana: Semana; proximaId?: string }) {
  const m = s.modulo!;
  return (
    <section id={`semana-${s.numero}`} aria-labelledby={`t${s.numero}`} className={`painel ${s.estado === "atual" ? "!shadow-[inset_0_0_0_2px_#6339F5]" : ""}`}>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <span aria-hidden="true" className={`porta grid h-14 w-11 shrink-0 place-items-center font-titulo text-lg font-extrabold ${s.estado === "feita" ? "bg-lima text-noite" : s.estado === "atual" ? "bg-roxo text-white" : "bg-alto text-texto"}`}>
          {s.numero}
        </span>
        <div className="flex-1 basis-48">
          <h2 id={`t${s.numero}`} className="titulo-painel">
            <span className="sr-only">Semana {s.numero}: </span>
            {m.titulo}
          </h2>
          {m.projeto ? (
            <p className="text-sm text-suave">
              <strong className="text-lima">Projeto:</strong> <Rico>{m.projeto}</Rico>
            </p>
          ) : (
            m.descricao && <p className="text-sm text-suave">{m.descricao}</p>
          )}
        </div>
        {!m.liberado ? (
          <span className="selo">Não incluída no seu acesso</span>
        ) : m.licoes.length > 0 ? (
          <span className={s.estado === "feita" ? "selo-lima" : "selo"}>
            {s.feitas} de {m.licoes.length}
          </span>
        ) : null}
      </div>
      <Objetivos itens={m.objetivos} />
      {m.liberado && <Licoes licoes={m.licoes} proximaId={proximaId} />}
    </section>
  );
}

function Objetivos({ itens }: { itens: string[] }) {
  if (!itens.length) return null;
  return (
    <details className="group mt-2">
      <summary className="link cursor-pointer list-none text-sm">
        <ChevronDown aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-180" /> O que você sai fazendo
      </summary>
      <ul className="grid gap-2 rounded-xl bg-chao p-4 text-sm text-suave">
        {itens.map((o) => (
          <li key={o} className="flex gap-2.5">
            <span aria-hidden="true" className="porta mt-1.5 h-2.5 w-2 shrink-0 bg-lima" />
            <span><Rico>{o}</Rico></span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function Licoes({ licoes, proximaId }: { licoes: NonNullable<Semana["modulo"]>["licoes"]; proximaId?: string }) {
  return (
    <ul className="mt-3 grid gap-1">
      {licoes.map((l) => {
        const agora = l.id === proximaId;
        return (
          <li key={l.id}>
            <Link href={`/app/licao/${l.id}`} className={`flex min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-alto ${agora ? "bg-alto" : ""}`}>
              <span aria-hidden="true" className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${l.concluida ? "bg-lima text-noite" : agora ? "bg-roxo text-white" : "shadow-[inset_0_0_0_2px_#766bb0]"}`}>
                {l.concluida ? <Check className="h-4 w-4" /> : agora ? <Play className="h-3 w-3" /> : null}
              </span>
              <span className={`flex-1 ${agora ? "font-semibold" : ""}`}>{l.titulo}</span>
              <span className="shrink-0 text-[13px] text-fraco">{l.concluida ? "Concluída" : `${l.tempoEstimado} min`}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
