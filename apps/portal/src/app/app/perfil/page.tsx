import { prisma } from "@funcode/db";
import { FormAcao } from "@/components/form-acao";
import { TrocarSenha } from "@/components/trocar-senha";
import { salvarDados } from "@/server/acoes-conta";
import { exigirSessao } from "@/server/guardas";

export const metadata = { title: "Perfil" };

export default async function Perfil() {
  const eu = await exigirSessao();
  const u = await prisma.user.findUniqueOrThrow({ where: { id: eu.id }, select: { nome: true, email: true, telefone: true } });
  return (
    <div className="space-y-4">
      <h1 className="titulo-pagina">Perfil</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 text-lg font-bold">Seus dados</h2>
          <p className="mb-3 text-tinta-clara">{u.email}</p>
          <FormAcao acao={salvarDados} botao="Salvar">
            <div>
              <label htmlFor="nome" className="rotulo">Nome</label>
              <input id="nome" name="nome" defaultValue={u.nome} required className="campo" />
            </div>
            <div>
              <label htmlFor="telefone" className="rotulo">Telefone</label>
              <input id="telefone" name="telefone" type="tel" defaultValue={u.telefone ?? ""} className="campo" />
            </div>
          </FormAcao>
        </section>
        <section className="card">
          <h2 className="mb-3 text-lg font-bold">Senha</h2>
          <TrocarSenha />
        </section>
      </div>
    </div>
  );
}
