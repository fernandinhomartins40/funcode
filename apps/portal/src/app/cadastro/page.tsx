import Link from "next/link";
import { Moldura } from "@/components/moldura";
import { cadastroAberto } from "@/server/configuracao";
import { FormularioCadastro } from "./formulario";

export const metadata = { title: "Criar conta" };
// A chave é lida no servidor em cada pedido, e não na montagem da imagem.
export const dynamic = "force-dynamic";

export default function Cadastro() {
  if (!cadastroAberto()) {
    return (
      <Moldura titulo="As inscrições ainda não abriram" subtitulo="Por enquanto, só a equipe do Fun Code cria contas.">
        <p className="text-suave">
          Já recebeu a sua? <Link href="/entrar" className="link">Entrar</Link>
        </p>
      </Moldura>
    );
  }
  return (
    <Moldura titulo="Criar conta" subtitulo="Para maiores de 18 anos. O acesso ao curso é liberado depois da matrícula.">
      <FormularioCadastro />
    </Moldura>
  );
}
