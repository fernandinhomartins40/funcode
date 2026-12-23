import { Dialogo } from "./dialogo";
import { FormAcao } from "./form-acao";
import { alternarSituacao, redefinirSenhaDe } from "@/server/acoes-admin";

type Pessoa = { id: string; nome: string; situacao: string };

export function SenhaProvisoria({ pessoa, classeBotao = "btn-secundario" }: { pessoa: Pessoa; classeBotao?: string }) {
  return (
    <Dialogo rotulo="Gerar senha provisória" titulo={`Nova senha para ${pessoa.nome}?`} classeBotao={classeBotao}>
      <p>A senha atual deixa de valer e a pessoa sai de todos os aparelhos. A senha nova aparece aqui uma vez só: anote antes de fechar.</p>
      <FormAcao acao={redefinirSenhaDe} botao="Sim, gerar" classeBotao="btn-destrutivo w-full">
        <input type="hidden" name="id" value={pessoa.id} />
      </FormAcao>
    </Dialogo>
  );
}

export function SuspenderOuReativar({ pessoa, classeBotao }: { pessoa: Pessoa; classeBotao?: string }) {
  const suspensa = pessoa.situacao === "SUSPENSO";
  // A chave mantém cada estado com o seu formulário: a resposta de "suspender" não aparece em "reativar".
  return (
    <Dialogo rotulo={suspensa ? "Reativar acesso" : "Suspender acesso"} titulo={suspensa ? `Reativar ${pessoa.nome}?` : `Suspender ${pessoa.nome}?`} classeBotao={classeBotao ?? (suspensa ? "btn-secundario" : "btn-perigo")}>
      <p>{suspensa ? "O curso volta a abrir, com o progresso de antes." : "O curso fecha na hora. O progresso, a turma e o prazo de acesso continuam guardados."}</p>
      <FormAcao key={pessoa.situacao} acao={alternarSituacao} botao={suspensa ? "Sim, reativar" : "Sim, suspender"} classeBotao={suspensa ? "btn-primario w-full" : "btn-destrutivo w-full"}>
        <input type="hidden" name="id" value={pessoa.id} />
        <input type="hidden" name="situacao" value={suspensa ? "ATIVO" : "SUSPENSO"} />
      </FormAcao>
    </Dialogo>
  );
}
