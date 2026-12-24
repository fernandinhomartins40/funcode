import { redirect } from "next/navigation";
import { auth } from "@funcode/auth";
import { destinoSeguro } from "@funcode/auth/permissao";
import { Aviso } from "@/components/aviso";
import { Moldura } from "@/components/moldura";
import { cadastroAberto } from "@/server/configuracao";
import { FormularioEntrar } from "./formulario";

export const metadata = { title: "Entrar" };

export default async function Entrar({ searchParams }: { searchParams: Promise<{ proximo?: string; senha?: string }> }) {
  const { proximo, senha } = await searchParams;
  const destino = destinoSeguro(proximo);
  if ((await auth())?.user) redirect("/entrar/destino");
  return (
    <Moldura titulo="Entrar" subtitulo="Continue de onde você parou.">
      {senha === "nova" && (
        <div className="mb-4">
          <Aviso ok>Senha criada. Entre com ela.</Aviso>
        </div>
      )}
      <FormularioEntrar destino={destino} podeCriarConta={cadastroAberto()} />
    </Moldura>
  );
}
