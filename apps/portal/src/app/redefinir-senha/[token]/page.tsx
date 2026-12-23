import Link from "next/link";
import { conferirToken } from "@funcode/auth/recuperacao";
import { Aviso } from "@/components/aviso";
import { Moldura } from "@/components/moldura";
import { FormularioNovaSenha } from "./formulario";

export const metadata = { title: "Senha nova" };

export default async function RedefinirSenha({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <Moldura titulo="Criar senha nova">
      {(await conferirToken(token)) ? (
        <FormularioNovaSenha token={token} />
      ) : (
        <div className="space-y-4">
          <Aviso>Este link não vale mais.</Aviso>
          <Link href="/recuperar-senha" className="inline-flex min-h-[44px] items-center font-bold text-indigo underline">
            Pedir outro
          </Link>
        </div>
      )}
    </Moldura>
  );
}
