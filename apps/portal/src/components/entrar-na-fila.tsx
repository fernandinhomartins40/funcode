import { Dialogo } from "./dialogo";
import { FormAcao } from "./form-acao";
import { entrarNaFila } from "@/server/acoes-conta";

const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

function Maioridade() {
  return (
    <label className="marcar">
      <input type="checkbox" name="maior" required /> Tenho 18 anos ou mais
    </label>
  );
}

/** Fila de uma turma lotada. */
export function EntrarNaFilaDaTurma({ cohortId, nome }: { cohortId: string; nome: string }) {
  return (
    <Dialogo rotulo="Entrar na lista de espera" nomeAcessivel={`Entrar na lista de espera de ${nome}`} titulo={`Lista de espera: ${nome}`} classeBotao="btn-primario">
      <p>A turma está lotada. Entrando na lista, a equipe pode chamar você quando abrir vaga, na ordem de chegada. Não há cobrança.</p>
      <FormAcao acao={entrarNaFila} botao="Entrar na lista">
        <input type="hidden" name="cohortId" value={cohortId} />
        <Maioridade />
      </FormAcao>
    </Dialogo>
  );
}

/** Fila de uma cidade que ainda não tem turma. */
export function EntrarNaFilaDaCidade() {
  return (
    <FormAcao acao={entrarNaFila} botao="Avisar quando houver turma" className="space-y-3">
      <div className="grid grid-cols-[minmax(0,1fr)_92px] gap-3">
        <div>
          <label htmlFor="cidade" className="rotulo">Cidade</label>
          <input id="cidade" name="cidade" required minLength={3} maxLength={80} autoComplete="address-level2" className="campo" />
        </div>
        <div>
          <label htmlFor="uf" className="rotulo">Estado</label>
          <select id="uf" name="uf" defaultValue="SP" className="campo">
            {UFS.map((u) => <option key={u}>{u}</option>)}
          </select>
        </div>
      </div>
      <Maioridade />
    </FormAcao>
  );
}
