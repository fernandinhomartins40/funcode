import { Confirmar } from "./dialogo";
import { faz } from "@/lib/texto";
import { sairDaFila } from "@/server/acoes-conta";
import type { filasDoAluno } from "@/server/turmas";

/** Os lugares do aluno nas listas de espera. Mostra a posição dele, nada sobre os outros. */
export function MeusLugares({ lugares }: { lugares: Awaited<ReturnType<typeof filasDoAluno>> }) {
  if (!lugares.length) return null;
  return (
    <section aria-labelledby="minha-espera" className="painel">
      <h2 id="minha-espera" className="titulo-painel">Você está na lista de espera</h2>
      <p className="mb-4 text-sm text-fraco">A equipe chama por ordem de chegada, e quem já pagou vem primeiro. Quando chamar, você recebe um aviso aqui no portal.</p>
      <ul className="lista">
        {lugares.map((l) => (
          <li key={l.id} className="flex items-center gap-4">
            <span className="porta grid h-16 w-14 shrink-0 place-items-center bg-lima font-titulo text-2xl font-extrabold text-noite">{l.posicao}º</span>
            <div className="flex-1">
              <p className="font-semibold">{l.porCidade ? `Próxima turma em ${l.nome}` : l.nome}</p>
              <p className="text-sm text-suave">
                <span className="sr-only">Sua posição: {l.posicao}º. </span>
                {l.posicao === 1 ? "Você é o primeiro da lista." : `${l.posicao - 1 === 1 ? "Há 1 pessoa" : `Há ${l.posicao - 1} pessoas`} antes de você.`}
              </p>
              <p className="text-[13px] text-fraco">Entrou: {faz(l.desde).toLowerCase()}</p>
            </div>
            {l.jaPagou ? <span className="selo-lima">Pago</span> : <Confirmar acao={sairDaFila} campos={{ id: l.id }} rotulo="Sair" nomeAcessivel={`Sair da lista de ${l.nome}`} titulo="Sair da lista de espera?" confirmar="Sair da lista">
              <p>Você perde o {l.posicao}º lugar em {l.nome}. Se entrar de novo, vai para o fim.</p>
            </Confirmar>}
          </li>
        ))}
      </ul>
    </section>
  );
}
