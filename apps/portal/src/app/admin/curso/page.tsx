import Link from "next/link";
import { prisma } from "@funcode/db";
import { Dialogo } from "@/components/dialogo";
import { FormAcao } from "@/components/form-acao";
import { Cabecalho, Vazio } from "@/components/pecas";
import { faz, plural } from "@/lib/texto";
import { publicarCurso } from "@/server/acoes-admin";
import { exigirAdmin } from "@/server/guardas";
import { comAcesso } from "@/server/painel";

export const metadata = { title: "Curso" };

export default async function CursoDoAdmin() {
  await exigirAdmin();
  const [cursos, comCurso, historico] = await Promise.all([
    prisma.course.findMany({
      orderBy: { ordem: "asc" },
      include: {
        modulos: {
          where: { extra: false },
          orderBy: { ordem: "asc" },
          include: { licoes: { where: { arquivada: false }, select: { _count: { select: { exercicios: { where: { arquivado: false } } } } } } },
        },
      },
    }),
    prisma.user.count({ where: { AND: [{ papel: "ALUNO" }, comAcesso()] } }),
    prisma.adminAuditLog.findMany({ where: { entidade: "Course" }, orderBy: { criadoEm: "desc" }, take: 5 }),
  ]);
  const alunos = plural(comCurso, "aluno com acesso", "alunos com acesso");

  return (
    <div className="space-y-5">
      <Cabecalho titulo="Curso" apoio="Aqui se decide se os alunos veem as aulas." />
      {cursos.length === 0 && (
        <Vazio titulo="Nenhum curso cadastrado" imagem="pensativo">
          <p>O curso é criado junto com a primeira conta de administrador.</p>
        </Vazio>
      )}
      {cursos.map((c) => {
        const semanas = c.modulos.map((m) => ({ ...m, total: m.licoes.length, exercicios: m.licoes.reduce((s, l) => s + l._count.exercicios, 0) }));
        const prontas = semanas.filter((s) => s.total > 0);
        const licoes = prontas.reduce((s, m) => s + m.total, 0);
        const mostra = `${plural(licoes, "lição", "lições")} em ${plural(prontas.length, "semana", "semanas")}`;
        return (
          <div key={c.id} className="space-y-5">
            <section aria-label={c.titulo} className="painel flex flex-col gap-5 sm:!p-7 md:flex-row md:items-center">
              <div className="flex-1">
                <p>{c.publicado ? <span className="selo-lima">Publicado</span> : <span className="selo-alerta">Rascunho</span>}</p>
                <h2 className="mt-2 text-2xl font-extrabold">{c.titulo}</h2>
                <p className="mt-2 max-w-xl text-suave">
                  {c.publicado
                    ? `Os alunos veem ${mostra}. Hoje isso alcança ${alunos}.`
                    : licoes
                      ? `Os alunos não veem nenhuma aula. Ao publicar, passam a ver ${mostra}. Hoje isso alcança ${alunos}.`
                      : "Os alunos não veem nenhuma aula, e ainda não há lição para publicar."}
                </p>
                <p className="mt-1 text-sm text-fraco">Professores e administradores veem o curso mesmo em rascunho.</p>
              </div>
              <div className="shrink-0">
                <Dialogo
                  rotulo={c.publicado ? "Voltar para rascunho" : "Publicar o curso"}
                  titulo={c.publicado ? `Tirar ${c.titulo} do ar?` : `Publicar ${c.titulo}?`}
                  classeBotao={c.publicado ? "btn-secundario" : "btn-primario"}
                >
                  <p>
                    {c.publicado
                      ? `As aulas somem da tela de ${alunos}. O progresso e as respostas ficam guardados e voltam quando publicar de novo.`
                      : `${alunos} passam a ver ${mostra}. As semanas sem lição aparecem fechadas. Quem não tem acesso continua sem ver.`}
                  </p>
                  <FormAcao acao={publicarCurso} botao={c.publicado ? "Sim, voltar para rascunho" : "Sim, publicar"} classeBotao={c.publicado ? "btn-destrutivo w-full" : "btn-primario w-full"}>
                    <input type="hidden" name="courseId" value={c.id} />
                    <input type="hidden" name="publicado" value={c.publicado ? "nao" : "sim"} />
                  </FormAcao>
                </Dialogo>
              </div>
            </section>

            {semanas.length > 0 && (
              <section className="painel">
                <h2 className="titulo-painel mb-1">O que o aluno vê, semana a semana</h2>
                <p className="mb-4 text-sm text-fraco">O texto vem dos arquivos do curso. Semana sem lição aparece na trilha só com o título, fechada.</p>
                <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {semanas.map((s) => (
                    <li key={s.id} className={`flex gap-3 rounded-xl p-3 ${s.total ? "bg-alto" : "bg-chao"}`}>
                      <span className={`porta grid h-12 w-10 shrink-0 place-items-center font-titulo text-lg font-extrabold ${s.total ? "bg-lima text-noite" : "bg-painel text-fraco"}`}>{s.ordem}</span>
                      <span>
                        <span className={`block text-sm font-semibold leading-snug ${s.total ? "" : "text-suave"}`}>{s.titulo}</span>
                        <span className="text-[13px] text-fraco">{s.total ? [plural(s.total, "lição", "lições"), s.exercicios ? plural(s.exercicios, "exercício", "exercícios") : null].filter(Boolean).join(", ") : "Fechada, sem lição"}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        );
      })}
      <section className="painel">
        <div className="flex items-center justify-between gap-2">
          <h2 className="titulo-painel">Publicações</h2>
          <Link href="/admin/auditoria?tipo=curso" className="link min-h-0 text-sm">Histórico</Link>
        </div>
        {historico.length === 0 ? (
          <p className="mt-2 text-suave">Ninguém publicou nem tirou do ar por esta tela ainda.</p>
        ) : (
          <ul className="lista mt-3">
            {historico.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 text-sm">
                <span className="font-semibold">{r.acao === "curso.publicado" ? "Publicado" : "Voltou para rascunho"}</span>
                <span className="text-fraco">{faz(r.criadoEm)}, por {r.atorNome}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
