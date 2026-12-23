import Link from "next/link";
import { CheckCheck } from "lucide-react";
import { prisma } from "@funcode/db";
import { AtivarAvisos } from "@/components/ativar-avisos";
import { Cabecalho, Vazio } from "@/components/pecas";
import { faz, plural } from "@/lib/texto";
import { marcarComoLidas } from "@/server/acoes-conta";
import { exigirSessao } from "@/server/guardas";
import { chavePublicaPush } from "@/server/push";

export const metadata = { title: "Avisos" };

export default async function Avisos() {
  const eu = await exigirSessao();
  const avisos = await prisma.notification.findMany({ where: { userId: eu.id }, orderBy: { criadoEm: "desc" }, take: 50 });
  const novos = avisos.filter((a) => !a.lidoEm).length;
  return (
    <div className="max-w-4xl space-y-5">
      <Cabecalho titulo="Avisos" apoio={novos ? plural(novos, "aviso não lido", "avisos não lidos") : "Tudo lido"}>
        {novos > 0 && (
          <form action={marcarComoLidas}>
            <button type="submit" className="btn-secundario">
              <CheckCheck aria-hidden="true" className="h-4 w-4" /> Marcar tudo como lido
            </button>
          </form>
        )}
      </Cabecalho>
      <AtivarAvisos chavePublica={chavePublicaPush()} />
      {avisos.length === 0 ? (
        <Vazio titulo="Nenhum aviso por enquanto" imagem="boas-vindas">
          <p>Recados sobre a sua turma e o seu acesso aparecem aqui.</p>
        </Vazio>
      ) : (
        <ul className="painel lista">
          {avisos.map((a) => (
            <li key={a.id} className="flex gap-3">
              <span aria-hidden="true" className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${a.lidoEm ? "bg-linha" : "bg-lima"}`} />
              <article className="flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h2 className={`font-bold ${a.lidoEm ? "text-suave" : ""}`}>
                    {a.titulo}
                    {!a.lidoEm && <span className="sr-only"> (não lido)</span>}
                  </h2>
                  <p className="text-[13px] text-fraco">{faz(a.criadoEm)}</p>
                </div>
                <p className="mt-1 whitespace-pre-line text-suave">{a.corpo}</p>
                <p className="flex flex-wrap items-center gap-3">
                  {a.autorNome && <span className="text-[13px] text-fraco">Enviado por {a.autorNome}</span>}
                  {a.link && a.link !== "/app/notificacoes" && a.link.startsWith("/") && <Link href={a.link} className="link text-sm">Abrir</Link>}
                </p>
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
