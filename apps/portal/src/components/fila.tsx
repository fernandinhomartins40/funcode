import Link from "next/link";
import { Confirmar } from "./dialogo";
import { faz } from "@/lib/texto";
import { tirarDaFila } from "@/server/acoes-turmas";
import type { NaFila } from "@/server/turmas";

/** A fila na ordem de chegada, para o admin. */
export function Fila({ pessoas }: { pessoas: NaFila[] }) {
  return (
    <ol className="lista">
      {pessoas.map((p, i) => {
        const nome = p.user?.nome ?? p.nome;
        const telefone = p.user?.telefone ?? p.telefone;
        return (
          <li key={p.id} className="flex items-center gap-3">
            <span className={`porta grid h-11 w-9 shrink-0 place-items-center font-titulo text-lg font-extrabold ${i === 0 ? "bg-lima text-noite" : "bg-alto text-texto"}`}>{i + 1}</span>
            <div className="flex-1">
              {p.user ? (
                <Link href={`/admin/alunos/${p.user.id}`} className="font-semibold hover:underline">{nome}</Link>
              ) : (
                <p className="font-semibold">{nome}</p>
              )}
              <p className="flex flex-wrap gap-x-3 text-[13px] text-fraco">
                <span className="[overflow-wrap:anywhere]">{p.user?.email ?? p.email}</span>
                {telefone && <span className="whitespace-nowrap">{telefone}</span>}
              </p>
              <p className="text-[13px] text-fraco">
                Entrou: {faz(p.criadoEm).toLowerCase()}
                {p.pagaEm && <span className="selo-lima ml-2">Já pagou</span>}
                {p.user?.situacao === "SUSPENSO" && <span className="selo-perigo ml-2">Suspenso, não é chamado</span>}
              </p>
            </div>
            {!p.pagaEm && <Confirmar acao={tirarDaFila} campos={{ id: p.id }} rotulo="Tirar" nomeAcessivel={`Tirar ${nome} da fila`} titulo={`Tirar ${nome} da fila?`} confirmar="Tirar da fila">
              <p>A pessoa perde o lugar e deixa de ver a lista de espera no portal. Se ela entrar de novo, vai para o fim.</p>
            </Confirmar>}
          </li>
        );
      })}
    </ol>
  );
}
