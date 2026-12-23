import Link from "next/link";
import { Moldura } from "@/components/moldura";
import { TrocarSenha } from "@/components/trocar-senha";
import { sair } from "@/server/acoes-conta";
import { exigirSessao } from "@/server/guardas";

export const metadata = { title: "Trocar senha" };

export default async function PaginaTrocarSenha() {
  const eu = await exigirSessao({ permitirSenhaProvisoria: true });
  return (
    <Moldura titulo="Trocar a senha" subtitulo={eu.precisaTrocarSenha ? "Sua senha é provisória. Crie a sua para continuar." : undefined}>
      <TrocarSenha />
      <div className="mt-4 flex justify-between">
        <Link href="/entrar/destino" className="inline-flex min-h-[44px] items-center text-indigo underline">Continuar</Link>
        <form action={sair}>
          <button type="submit" className="btn-fantasma">Sair</button>
        </form>
      </div>
    </Moldura>
  );
}
