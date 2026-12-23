import { trocarSenha } from "@/server/acoes-conta";
import { CampoSenha } from "./campo-senha";
import { FormAcao } from "./form-acao";

export function TrocarSenha() {
  return (
    <FormAcao acao={trocarSenha} botao="Trocar senha">
      <CampoSenha name="atual" rotulo="Senha atual" required />
      <CampoSenha name="nova" rotulo="Senha nova (ao menos 8 caracteres)" required minLength={8} autoComplete="new-password" />
      <CampoSenha name="confirmar" rotulo="Repita a senha nova" required autoComplete="new-password" />
    </FormAcao>
  );
}
