import Link from "next/link";
import { Moldura } from "@/components/moldura";
import { emailLigado } from "@/server/configuracao";
import { FormularioRecuperar } from "./formulario";

export const metadata = { title: "Recuperar a senha" };
export const dynamic = "force-dynamic";

export default function RecuperarSenha() {
  if (!emailLigado()) {
    return (
      <Moldura titulo="Recuperar a senha" subtitulo="O portal ainda não envia e-mail.">
        <p className="text-suave">Peça uma senha provisória à equipe do Fun Code. Ao entrar com ela, você cria a sua.</p>
        <p className="mt-4"><Link href="/entrar" className="link">Voltar para entrar</Link></p>
      </Moldura>
    );
  }
  return (
    <Moldura titulo="Recuperar a senha" subtitulo="Enviamos um link para o seu e-mail.">
      <FormularioRecuperar />
    </Moldura>
  );
}
