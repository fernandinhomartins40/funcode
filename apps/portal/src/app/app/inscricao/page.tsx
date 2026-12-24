import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@funcode/db";
import { EntrarNaFilaDaCidade, EntrarNaFilaDaTurma } from "@/components/entrar-na-fila";
import { FormularioInscricao } from "@/components/formulario-inscricao";
import { MeusLugares } from "@/components/meus-lugares";
import { Cabecalho, Vazio } from "@/components/pecas";
import { dataCurta } from "@/lib/datas";
import { TERMO, VERSAO_DO_TERMO } from "@/lib/termo";
import { MODALIDADE, plural } from "@/lib/texto";
import { MINUTOS_DE_RESERVA, planoDe } from "@/server/compras";
import { acessoDoAluno } from "@/server/acesso";
import { compraLigada, pagamento } from "@/server/configuracao";
import { exigirSessao } from "@/server/guardas";
import { pedidoAberto } from "@/server/inscricoes";
import { filasDoAluno, turmasAbertas } from "@/server/turmas";

export const metadata = { title: "Inscrição" };

export default async function Inscricao({ searchParams }: { searchParams: Promise<{ turma?: string }> }) {
  const eu = await exigirSessao();
  if (!compraLigada() || eu.papel !== "ALUNO") notFound();
  const aberto = await pedidoAberto(eu.id);
  if (aberto) redirect(`/app/inscricao/${aberto.id}`);
  const acesso = await acessoDoAluno(eu.id);
  if (acesso.contaSuspensa || acesso.porCurso.size > 0) {
    return (
      <div className="space-y-5">
        <Cabecalho titulo="Inscrição" />
        <Vazio titulo={acesso.contaSuspensa ? "Sua conta está suspensa" : "Você já está inscrito"} imagem={acesso.contaSuspensa ? "pensativo" : "comemorando"}>
          <p>{acesso.contaSuspensa ? "Fale com a equipe do Fun Code antes de fazer uma inscrição." : "O seu acesso ao curso está ativo. Não há nada para pagar."}</p>
          {!acesso.contaSuspensa && <Link href="/app/trilha" className="btn-primario">Abrir a trilha</Link>}
        </Vazio>
      </div>
    );
  }

  const [abertas, minhas, lugares, daTurma, online] = await Promise.all([
    turmasAbertas(eu.id),
    // Quem a equipe chamou da fila já tem o lugar e só falta pagar.
    prisma.cohort.findMany({ where: { situacao: { in: ["INSCRICOES_ABERTAS", "EM_ANDAMENTO", "RASCUNHO"] }, membros: { some: { userId: eu.id } } }, select: { id: true, nome: true, modalidade: true, cidade: true, uf: true, inicioEm: true } }),
    filasDoAluno(eu.id),
    planoDe(prisma, "turma"),
    planoDe(prisma, "online"),
  ]);
  const { turma: pedida } = await searchParams;
  const detalhe = (t: { modalidade: keyof typeof MODALIDADE; cidade: string | null; uf: string | null; inicioEm: Date | null }) =>
    [MODALIDADE[t.modalidade], t.modalidade !== "ONLINE" && t.cidade ? [t.cidade, t.uf].filter(Boolean).join(", ") : null, t.inicioEm ? `começa em ${dataCurta(t.inicioEm)}` : null].filter(Boolean).join(" · ");
  const opcoes = [
    ...minhas.map((t) => ({ id: t.id, nome: t.nome, online: t.modalidade === "ONLINE", detalhe: detalhe(t), vaga: "Seu lugar está garantido" })),
    ...abertas.filter((t) => !t.lotada).map((t) => ({ id: t.id, nome: t.nome, online: t.modalidade === "ONLINE", detalhe: detalhe(t), vaga: t.livres === null ? "Com vaga" : t.livres === 1 ? "Última vaga" : plural(t.livres, "vaga", "vagas") })),
  ];
  const cheias = abertas.filter((t) => t.lotada);
  const naFila = new Set(lugares.map((l) => l.fila));

  return (
    <div className="space-y-5">
      <Cabecalho titulo="Inscrição" apoio="12 semanas de curso e 1 ano de plataforma, em um pagamento só." />
      <FormularioInscricao
        turmas={opcoes}
        escolhida={opcoes.some((o) => o.id === pedida) ? pedida! : null}
        precos={{ turma: daTurma.precoCentavos, online: online.precoCentavos }}
        termo={TERMO}
        versao={VERSAO_DO_TERMO}
        minutos={MINUTOS_DE_RESERVA}
        teste={pagamento().modo === "simulado"}
      />

      <MeusLugares lugares={lugares} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {cheias.length > 0 && (
          <section className="painel">
            <h2 className="titulo-painel">Turmas lotadas</h2>
            <p className="mb-4 mt-1 text-sm text-fraco">Entre na lista de espera. Não há cobrança enquanto não houver vaga.</p>
            <ul className="lista">
              {cheias.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-titulo text-lg font-bold">{t.nome}</p>
                    <p className="text-sm text-suave">{detalhe(t)}</p>
                  </div>
                  {naFila.has(t.id) ? <span className="selo-lima">Você está na lista</span> : <EntrarNaFilaDaTurma cohortId={t.id} nome={t.nome} />}
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className={`painel ${cheias.length ? "" : "lg:col-span-2 lg:grid lg:grid-cols-2 lg:gap-8"}`}>
          <div>
            <h2 className="titulo-painel">Sua cidade não tem turma?</h2>
            <p className="mb-4 mt-1 text-sm text-fraco">Deixe a cidade. A procura mostra à equipe onde abrir a próxima turma. Não há cobrança nem compromisso.</p>
          </div>
          <EntrarNaFilaDaCidade />
        </section>
      </div>
    </div>
  );
}
