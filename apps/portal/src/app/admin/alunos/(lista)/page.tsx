import Link from "next/link";
import { prisma, type Prisma } from "@funcode/db";
import { FormAcao } from "@/components/form-acao";
import { criarPessoa } from "@/server/acoes-admin";
import { exigirAdmin } from "@/server/guardas";

export const metadata = { title: "Pessoas" };

export default async function Pessoas({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await exigirAdmin();
  const q = (await searchParams).q?.trim() ?? "";
  const contem = { contains: q, mode: "insensitive" as const };
  const where: Prisma.UserWhereInput = q ? { OR: [{ nome: contem }, { email: contem }] } : {};
  // ponytail: sem paginação; entra quando passar de 100 contas.
  const pessoas = await prisma.user.findMany({ where, orderBy: { criadoEm: "desc" }, take: 100 });
  return (
    <div className="space-y-4">
      <h1 className="titulo-pagina">Pessoas</h1>
      <form className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="Nome ou e-mail" aria-label="Buscar" className="campo" />
        <button type="submit" className="btn-secundario">Buscar</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="tabela">
          <thead>
            <tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Situação</th></tr>
          </thead>
          <tbody>
            {pessoas.map((p) => (
              <tr key={p.id}>
                <td><Link href={`/admin/alunos/${p.id}`} className="text-indigo underline">{p.nome}</Link></td>
                <td>{p.email}</td>
                <td>{p.papel.toLowerCase()}</td>
                <td>{p.situacao.toLowerCase()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {pessoas.length === 0 && <p className="p-2">Ninguém encontrado.</p>}
      </div>
      <section className="card">
        <h2 className="mb-3 text-lg font-bold">Criar conta</h2>
        <FormAcao acao={criarPessoa} botao="Criar conta">
          <div className="grid gap-3 sm:grid-cols-3">
            <input name="nome" required minLength={3} placeholder="Nome" aria-label="Nome" className="campo" />
            <input name="email" type="email" required placeholder="E-mail" aria-label="E-mail" className="campo" />
            <select name="papel" aria-label="Papel" className="campo">
              <option value="ALUNO">Aluno</option>
              <option value="INSTRUTOR">Instrutor</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
        </FormAcao>
      </section>
    </div>
  );
}
