// O que a Oficina sabe de um projeto. Pergunta ao servidor de tempos em tempos enquanto está à vista: é assim que o
// Painel, o Código e a Prévia acompanham o que a IA, o aluno ou um editor de fora mudam nos arquivos.
import { useCallback, useEffect, useRef, useState } from "react";
import type { EstadoOficina } from "../../../src/ensino/tipos";
import { api, mostrarErro, post } from "@/lib/socket";

export type Valor = string | number | boolean;

export function useOficina(projetoId: string) {
  const [dados, setDados] = useState<EstadoOficina>();
  /** O que o aluno está mexendo agora: a tela mostra isto até o arquivo confirmar. */
  const [rascunho, setRascunho] = useState<Record<string, Valor>>({});
  const ultimo = useRef("");
  const pedindo = useRef(false);
  const atualizar = useCallback(async () => {
    if (pedindo.current) return;
    pedindo.current = true;
    const r = await api<EstadoOficina>("GET", `/projetos/${projetoId}/oficina`);
    pedindo.current = false;
    if (!r.ok) return;
    const texto = JSON.stringify(r.dados);
    if (texto !== ultimo.current) (ultimo.current = texto), setDados(r.dados);
  }, [projetoId]);
  useEffect(() => {
    void atualizar();
    const t = setInterval(() => !document.hidden && void atualizar(), 1000);
    return () => clearInterval(t);
  }, [atualizar]);

  // Uma gravação por vez em cada controle; o valor mais novo ganha, e arrastar não vira fila de gravações.
  const esperando = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const vez = useRef(new Map<string, number>());
  const mudar = useCallback(
    (chave: string, valor: Valor, atraso = 0) => {
      setRascunho((r) => ({ ...r, [chave]: valor }));
      const n = (vez.current.get(chave) ?? 0) + 1;
      vez.current.set(chave, n);
      clearTimeout(esperando.current.get(chave));
      const gravar = () => {
        esperando.current.delete(chave);
        fila.current = fila.current.then(async () => {
          if (vez.current.get(chave) !== n) return; // já há um valor mais novo
          await post(`/projetos/${projetoId}/painel`, { chave, valor });
          pedindo.current = false;
          await atualizar();
          if (vez.current.get(chave) === n) setRascunho(({ [chave]: _, ...resto }) => resto);
        });
      };
      if (atraso) esperando.current.set(chave, setTimeout(gravar, atraso));
      else gravar();
    },
    [projetoId, atualizar],
  );
  const dispensar = useCallback(
    async (chave: string) => {
      const r = await api("POST", `/projetos/${projetoId}/painel/dispensar`, { chave });
      if (!r.ok) mostrarErro(r.erro);
      await atualizar();
    },
    [projetoId, atualizar],
  );
  return { dados, rascunho, mudar, dispensar, atualizar };
}
export type Oficina = ReturnType<typeof useOficina>;
