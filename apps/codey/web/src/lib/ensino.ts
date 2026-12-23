// Estado das telas de ensino. Pontos de encaixe: a E1 troca useMissao pela missão carregada e pelo progresso guardado
// (hoje o passo vale só enquanto o app está aberto e nada é conferido); a E3 troca a lista de exercícios.
import { useCallback, useState } from "react";
import { lerGuia, passoValido } from "../../../src/ensino/anel";
import { EXERCICIOS_EXEMPLO, MISSAO_EXEMPLO } from "../../../src/ensino/exemplo";

export function useGuia() {
  const [guia, setGuia] = useState(() => lerGuia(localStorage.getItem("guia")));
  const mudar = useCallback((ligado: boolean) => {
    localStorage.setItem("guia", ligado ? "com" : "sem");
    setGuia(ligado);
  }, []);
  return [guia, mudar] as const;
}

export function useMissao() {
  const [passo, setPasso] = useState(0);
  const missao = MISSAO_EXEMPLO;
  return { missao, passo, irPara: (n: number) => setPasso(passoValido(missao, n)), feitos: [] as number[], exercicios: EXERCICIOS_EXEMPLO };
}
export type MissaoNaTela = ReturnType<typeof useMissao>;
