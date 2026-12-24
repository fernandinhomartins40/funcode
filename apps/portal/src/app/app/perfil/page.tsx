import { prisma } from "@funcode/db";
import { FormAcao } from "@/components/form-acao";
import { Avatar, Cabecalho } from "@/components/pecas";
import { TrocarSenha } from "@/components/trocar-senha";
import { dataCurta } from "@/lib/datas";
import { PAPEL } from "@/lib/texto";
import { salvarDados } from "@/server/acoes-conta";
import { painelDoAluno } from "@/server/aluno";
import { exigirSessao } from "@/server/guardas";

export const metadata = { title: "Perfil" };

export default async function Perfil() {
  const eu = await exigirSessao();
  const [u, { situacao }] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: eu.id },
      select: {
        nome: true,
        email: true,
        telefone: true,
        papel: true,
        criadoEm: true,
        membroTurmas: { select: { cohort: { select: { nome: true } } } },
        assinaturas: { where: { status: { in: ["ATIVA", "CANCELADA", "INADIMPLENTE"] } }, select: { cicloFimEm: true, semExpiracao: true } },
      },
    }),
    painelDoAluno(eu.id),
  ]);
  const fim = u.assinaturas.map((a) => a.cicloFimEm).filter((d): d is Date => !!d && d.getTime() > Date.now()).sort((a, b) => b.getTime() - a.getTime())[0];
  const acesso =
    situacao === "suspenso" ? "Suspenso"
    : u.papel !== "ALUNO" ? "Todo o conteúdo"
    : situacao === "sem-acesso" ? "Ainda não liberado"
    : u.assinaturas.some((a) => a.semExpiracao) ? "Ativo, sem prazo"
    : fim ? `Ativo até ${dataCurta(fim)}` : "Ativo";
  const dados = [
    ["E-mail", u.email],
    ["Acesso ao curso", acesso],
    ["Turma", u.membroTurmas.map((m) => m.cohort.nome).join(", ") || "Nenhuma"],
    ["Conta criada em", new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" }).format(u.criadoEm)],
  ];
  return (
    <div className="space-y-5">
      <Cabecalho titulo="Perfil" />
      <section className="painel flex flex-col gap-5 sm:flex-row sm:items-center">
        <Avatar nome={u.nome} className="h-20 w-20 text-2xl" />
        <div className="flex-1">
          <h2 className="text-xl font-extrabold">{u.nome}</h2>
          <p className="mt-1"><span className="selo">{PAPEL[u.papel]}</span></p>
        </div>
        <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          {dados.map(([rotulo, valor]) => (
            <div key={rotulo}>
              <dt className="text-fraco">{rotulo}</dt>
              <dd className="break-all font-semibold">{valor}</dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="grid items-start gap-5 md:grid-cols-2">
        <section className="painel">
          <h2 className="titulo-painel mb-4">Seus dados</h2>
          <FormAcao acao={salvarDados} botao="Salvar dados">
            <div>
              <label htmlFor="nome" className="rotulo">Nome</label>
              <input id="nome" name="nome" defaultValue={u.nome} required autoComplete="name" className="campo" />
            </div>
            <div>
              <label htmlFor="telefone" className="rotulo">Telefone (opcional)</label>
              <input id="telefone" name="telefone" type="tel" defaultValue={u.telefone ?? ""} autoComplete="tel" className="campo" />
            </div>
          </FormAcao>
        </section>
        <section className="painel">
          <h2 className="titulo-painel mb-4">Senha</h2>
          <TrocarSenha />
        </section>
      </div>
    </div>
  );
}
