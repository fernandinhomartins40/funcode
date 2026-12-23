import { CICLO } from "../../../src/ensino/anel";

/** Pedir, Planejar, Criar, Testar e Salvar, com a etapa de agora marcada (por cor, traço e texto para quem não vê). */
export function CicloPedido({ fase }: { fase: number }) {
  return (
    <ol className="ciclo" aria-label="O ciclo de um pedido">
      {CICLO.map((nome, i) => (
        <li key={nome} aria-current={i === fase ? "step" : undefined}>
          {nome}
          {i === fase && <span className="sr-only"> (agora)</span>}
        </li>
      ))}
    </ol>
  );
}
