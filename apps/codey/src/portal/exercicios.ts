// Os exercícios de cada conta neste PC: a fila do que falta mandar ao portal (a mesma dos passos, `fila.ts`) e a lista
// do que a conta já resolveu, aqui ou no portal. Sem conta, fica tudo junto em "" até a primeira que conectar.
import { z } from "zod";
import { gravarAtomico, lerJsonDeDados } from "../config.js";
import { exercicioFeito, exerciciosResolvidos, type ExercicioFeito, type RespostaDeExercicio } from "../contratos/index.js";
import { criarFila, type Tipo } from "./fila.js";

export const chaveDoExercicio = (e: { id: string; versao: number }) => `${e.id}@${e.versao}`;

const tipoExercicio = (registrar: (t: string) => void): Tipo<ExercicioFeito> => ({
  rota: "/api/codey/exercicios",
  ler: (x) => exercicioFeito.safeParse(x).data,
  mesmo: (a, b) => a.exercicio.id === b.exercicio.id && a.exercicio.versao === b.exercicio.versao,
  decidir(r) {
    if (r.status === 200) return ["gravado", "repetido"].includes(r.dados?.resultado) ? "tirar" : undefined;
    if (r.status === 409 && ["desconhecido", "versao-nova", "sem-acesso"].includes(r.dados?.resultado)) return "adiar";
    if (r.status === 400 || (r.status === 422 && ["resposta-errada", "versao-antiga"].includes(r.dados?.resultado))) {
      registrar(`exercício recusado pelo portal: ${r.dados?.resultado ?? "formato"}`);
      return "tirar";
    }
    return undefined; // inclui o 404 de um portal que ainda não tem a rota
  },
});

const guardado = z.record(z.string().max(80), z.array(z.string().max(20)).max(2000));

export function criarExercicios(pasta: string, registrar: (t: string) => void = (t) => console.log(`[portal] ${t}`)) {
  const fila = criarFila(`${pasta}/respostas.json`, tipoExercicio(registrar), registrar);
  const arquivo = `${pasta}/exercicios.json`;
  let contas: Record<string, string[]> = guardado.safeParse(lerJsonDeDados(arquivo)).data ?? {};
  const gravar = (novo: typeof contas) => {
    gravarAtomico(arquivo, JSON.stringify(novo));
    contas = novo;
  };
  /** Junta ao que a conta já tem. Diz se entrou algo novo. */
  function marcar(dono: string, itens: { id: string; versao: number }[]): boolean {
    const antes = contas[dono] ?? [];
    const depois = [...new Set([...antes, ...itens.map(chaveDoExercicio)])];
    if (depois.length === antes.length) return false;
    gravar({ ...contas, [dono]: depois });
    return true;
  }
  return {
    fila,
    marcar,
    resolvidos: (dono: string): Set<string> => new Set(contas[dono]),
    /** Um acerto. Vai primeiro para a fila: se o app fechar no meio, o portal ainda o recebe. */
    acertou(id: string, versao: number, resposta: RespostaDeExercicio, conta: string | undefined): void {
      fila.adicionar({ versao: 1, tipo: "exercicio-feito", exercicio: { id, versao }, resposta }, conta);
      marcar(conta ?? "", [{ id, versao }]);
    },
    /** A lista que o portal mandou. Nulo: não tem a forma esperada. */
    receber(dono: string, lista: unknown): boolean | null {
      const lida = exerciciosResolvidos.safeParse(lista);
      return lida.success ? marcar(dono, lida.data) : null;
    },
    adotar(conta: string, antes?: string): void {
      fila.adotar(conta, antes);
      const juntar = ["", ...(antes ? [antes] : [])].filter((d) => contas[d]);
      if (!juntar.length) return;
      const novo = { ...contas, [conta]: [...new Set([...(contas[conta] ?? []), ...juntar.flatMap((d) => contas[d])])] };
      for (const d of juntar) delete novo[d];
      gravar(novo);
    },
  };
}
