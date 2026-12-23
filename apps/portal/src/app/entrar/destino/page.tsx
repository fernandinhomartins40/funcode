import { redirect } from "next/navigation";
import { inicioDoPapel } from "@funcode/auth/permissao";
import { exigirSessao } from "@/server/guardas";

export default async function Destino() {
  const usuario = await exigirSessao();
  redirect(inicioDoPapel(usuario.papel));
}
