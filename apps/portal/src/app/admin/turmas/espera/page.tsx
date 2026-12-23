import Link from "next/link";
import { Plus } from "lucide-react";
import { Fila } from "@/components/fila";
import { Cabecalho, Vazio } from "@/components/pecas";
import { plural } from "@/lib/texto";
import { exigirAdmin } from "@/server/guardas";
import { todasAsFilas } from "@/server/turmas";

export const metadata = { title: "Lista de espera" };

export default async function ListasDeEspera() {
  await exigirAdmin();
  const filas = await todasAsFilas();
  const total = filas.reduce((s, f) => s + f.pessoas.length, 0);
  // Cidades primeiro: é onde falta abrir turma.
  filas.sort((a, b) => Number(!a.uf) - Number(!b.uf) || b.pessoas.length - a.pessoas.length);
  return (
    <div className="space-y-5">
      <Cabecalho titulo="Lista de espera" voltar={{ href: "/admin/turmas", rotulo: "Turmas" }} apoio={total ? `${plural(total, "lugar", "lugares")} em ${plural(filas.length, "fila", "filas")}, por ordem de chegada` : undefined} />
      {filas.length === 0 ? (
        <Vazio titulo="Ninguém está esperando" imagem="boas-vindas">
          <p>O aluno entra na fila pela tela Turma do portal: quando a turma lotou ou quando a cidade dele ainda não tem turma.</p>
          <Link href="/admin/turmas" className="btn-secundario">Ver as turmas</Link>
        </Vazio>
      ) : (
        <div className="gap-5 xl:columns-2">
          {filas.map((f) => (
            <section key={f.chave} aria-label={f.turma?.nome ?? `${f.cidade}, ${f.uf}`} className="painel mb-5 break-inside-avoid space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[13px] font-semibold text-lima">{f.uf ? "Cidade" : "Turma"}</p>
                  <h2 className="text-xl font-extrabold">{f.turma?.nome ?? `${f.cidade}, ${f.uf}`}</h2>
                  <p className="text-sm text-fraco">
                    {plural(f.pessoas.length, "pessoa", "pessoas")}
                    {f.turma?.vagas != null && `, ${f.turma._count.membros} de ${f.turma.vagas} vagas ocupadas`}
                    {f.uf && !f.turmasDaCidade.length && ", sem turma nesta cidade"}
                  </p>
                </div>
                {f.turma ? (
                  <Link href={`/admin/turmas/${f.turma.id}/espera`} className="btn-secundario">Abrir a turma</Link>
                ) : f.turmasDaCidade.length ? (
                  <Link href={`/admin/turmas/${f.turmasDaCidade[0]!.id}/espera`} className="btn-secundario">Chamar na turma</Link>
                ) : (
                  <Link href={`/admin/turmas/nova?${new URLSearchParams({ cidade: f.cidade!, uf: f.uf! })}`} className="btn-primario">
                    <Plus aria-hidden="true" className="h-4 w-4" /> Criar turma
                  </Link>
                )}
              </div>
              <Fila pessoas={f.pessoas} />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
