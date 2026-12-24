import Link from "next/link";
import { notFound } from "next/navigation";
import { CreditCard } from "lucide-react";
import { prisma } from "@funcode/db";
import { Cabecalho } from "@/components/pecas";
import { reais } from "@/lib/dinheiro";
import { simular } from "@/server/acoes-pagamento";
import { pagamento } from "@/server/configuracao";
import { exigirSessao } from "@/server/guardas";

export const metadata = { title: "Cartão de teste" };

/** Fica no lugar da página do Asaas quando o pagamento é simulado. Não pede cartão. */
export default async function CartaoDeTeste({ params }: { params: Promise<{ cobranca: string }> }) {
  const eu = await exigirSessao();
  if (pagamento().modo !== "simulado") notFound();
  const p = await prisma.payment.findFirst({ where: { gatewayId: (await params).cobranca, userId: eu.id, provedor: "simulado", status: { in: ["PENDENTE", "ATRASADO"] } } });
  if (!p) notFound();
  return (
    <div className="mx-auto max-w-[620px] space-y-5">
      <Cabecalho titulo="Página de teste do cartão" apoio="No curso de verdade, aqui abriria a página da empresa de pagamento." />
      <section className="painel space-y-5 sm:!p-7">
        <div className="relative isolate overflow-hidden rounded-2xl bg-roxo p-5 text-white">
          <div aria-hidden="true" className="porta absolute -right-6 -top-6 -z-10 h-44 w-40 bg-roxo-fundo" />
          <CreditCard aria-hidden="true" className="h-8 w-8" />
          <p className="mt-6 text-sm text-[#efeaff]">{p.descricao}</p>
          <p className="font-titulo text-[34px] font-extrabold leading-tight">{reais(p.valorCentavos)}</p>
        </div>
        <p className="text-suave">Não digite cartão nenhum: esta página não tem onde digitar. Escolha o que o banco responderia.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <form action={simular}>
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="passo" value="pagar" />
            <button type="submit" className="btn-primario w-full">Cartão aprovado</button>
          </form>
          <Link href={`/app/inscricao/${p.id}`} className="btn-secundario">Cartão recusado</Link>
        </div>
      </section>
    </div>
  );
}
