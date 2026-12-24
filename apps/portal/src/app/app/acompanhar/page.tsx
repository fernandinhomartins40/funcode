import Link from "next/link";
import { prisma } from "@funcode/db";
import { Acompanhar, type Missoes } from "@/components/acompanhar/tela";
import { AtivarAvisos } from "@/components/ativar-avisos";
import { LinksDosProjetos } from "@/components/links-dos-projetos";
import { Cabecalho, Vazio } from "@/components/pecas";
import { computadoresDe, linksDosProjetos } from "@/server/aparelhos";
import { enderecoDaPonte } from "@/server/configuracao";
import { exigirSessao } from "@/server/guardas";
import { chavePublicaPush } from "@/server/push";

export const metadata = { title: "Acompanhar" };

/** Só o que a tela usa de cada missão: título e nomes dos passos. */
async function missoesPublicadas(): Promise<Missoes> {
  const linhas = await prisma.missao.findMany({ where: { arquivada: false }, select: { id: true, semana: true, conteudo: true } });
  return Object.fromEntries(
    linhas.map((m) => {
      const c = m.conteudo as { titulo?: unknown; passos?: { titulo?: unknown }[] };
      return [m.id, { semana: m.semana, titulo: String(c.titulo ?? m.id), passos: (c.passos ?? []).map((p) => String(p?.titulo ?? "")) }];
    }),
  );
}

export default async function PaginaDeAcompanhar({ searchParams }: { searchParams: Promise<{ computador?: string }> }) {
  const eu = await exigirSessao();
  const cabecalho = (
    <Cabecalho titulo="Acompanhar" apoio={<span className="hidden sm:inline">O Codey do seu computador, de onde você estiver.</span>}>
      <Link href="/app/perfil/aparelhos" className="btn-fantasma text-sm">Computadores</Link>
    </Cabecalho>
  );
  const parado = (titulo: string, frase: string, acao?: React.ReactNode, depois?: React.ReactNode) => (
    <div className="space-y-4">
      {cabecalho}
      <Vazio titulo={titulo} imagem="apontando">
        <p>{frase}</p>
        {acao}
      </Vazio>
      {depois}
    </div>
  );
  if (!enderecoDaPonte()) return parado("Ainda não está disponível", "Em breve você vai poder acompanhar os projetos do seu computador por aqui.");
  if (eu.situacao === "SUSPENSO") return parado("Seu acesso está suspenso", "Enquanto isso, não dá para acompanhar nem comandar o computador. Fale com a equipe do Fun Code.");
  const [pcs, missoes, projetos, { computador }] = await Promise.all([computadoresDe(eu.id), missoesPublicadas(), linksDosProjetos(eu.id), searchParams]);
  const links = <LinksDosProjetos projetos={projetos} />;
  if (!pcs.length) {
    return parado("Nenhum computador conectado", "Conecte o Codey do seu PC à sua conta. Depois disso, ele aparece aqui.", <p><Link href="/app/perfil/aparelhos" className="btn-primario">Conectar um computador</Link></p>, links);
  }
  return (
    <div className="space-y-4">
      {cabecalho}
      <Acompanhar
        escolhido={typeof computador === "string" ? computador : undefined}
        missoes={missoes}
        avisos={
          <AtivarAvisos
            chavePublica={chavePublicaPush()}
            titulo="Avisar quando a IA esperar por você?"
            texto="Com a tela fechada, este aparelho recebe um aviso quando houver um pedido. O aviso não leva nada da conversa."
            chaveDispensa="funcode:avisos-de-pedido-dispensado"
          />
        }
      />
      {links}
    </div>
  );
}
