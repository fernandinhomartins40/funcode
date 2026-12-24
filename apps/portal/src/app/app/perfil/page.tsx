import { prisma } from "@funcode/db";
import Link from "next/link";
import { ChevronRight, Laptop, MonitorSmartphone } from "lucide-react";
import { FormAcao } from "@/components/form-acao";
import { Avatar, Cabecalho } from "@/components/pecas";
import { TrocarSenha } from "@/components/trocar-senha";
import { dataCurta } from "@/lib/datas";
import { PAPEL, plural } from "@/lib/texto";
import { salvarDados } from "@/server/acoes-conta";
import { painelDoAluno } from "@/server/aluno";
import { computadoresDe } from "@/server/aparelhos";
import { enderecoDaPonte } from "@/server/configuracao";
import { exigirSessao } from "@/server/guardas";

export const metadata = { title: "Perfil" };

export default async function Perfil() {
  const eu = await exigirSessao();
  const [u, { situacao }, pcs] = await Promise.all([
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
    enderecoDaPonte() ? computadoresDe(eu.id) : null,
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
      {pcs && pcs.length > 0 && (
        <Link href="/app/acompanhar" className="painel flex items-center gap-4 transition-colors hover:bg-alto">
          <span className="porta grid h-16 w-14 shrink-0 place-items-center bg-lima text-noite">
            <MonitorSmartphone aria-hidden="true" className="h-7 w-7" />
          </span>
          <span className="flex-1">
            <span className="titulo-painel block">Acompanhar pelo celular</span>
            <span className="text-sm text-suave">Veja o que a IA está fazendo e responda aos pedidos</span>
          </span>
          <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-lilas" />
        </Link>
      )}
      {pcs && (
        <Link href="/app/perfil/aparelhos" className="painel flex items-center gap-4 transition-colors hover:bg-alto">
          <span className="porta grid h-16 w-14 shrink-0 place-items-center bg-roxo text-white">
            <Laptop aria-hidden="true" className="h-7 w-7" />
          </span>
          <span className="flex-1">
            <span className="titulo-painel block">Computadores</span>
            <span className="text-sm text-suave">
              {pcs.length ? `${plural(pcs.length, "conectado", "conectados")}, ${plural(pcs.filter((p) => p.ligado).length, "ligado", "ligados")} agora` : "Conecte o Codey do seu PC à sua conta"}
            </span>
          </span>
          <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-lilas" />
        </Link>
      )}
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
