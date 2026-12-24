// Estado das telas de ensino. As missões e o progresso vêm do servidor local (src/ensino/motor.ts): a tela mostra e pede,
// quem confere e guarda é ele. O exemplo da Oficina e dos Exercícios fica à parte, em memória, até a E2 e a E3.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { lerGuia, passoValido } from "../../../src/ensino/anel";
import { EXERCICIOS_EXEMPLO, MISSAO_EXEMPLO } from "../../../src/ensino/exemplo";
import type { EstadoMissoes, Missao, SemanaDeMissoes } from "../../../src/ensino/tipos";
import { api, mostrarErro, ouvirMissoes, post } from "@/lib/socket";

/** Uma missão num projeto, com o conteúdo dela. Índices de passo a partir de 0. */
export interface MissaoNoProjeto {
  projetoId: string;
  semana: number;
  missao: Missao;
  feitos: number[];
  atual: number;
  terminou: boolean;
  aberta: boolean;
  mexeu: string;
}
export type MissaoDaTrilha = SemanaDeMissoes["missoes"][number];

/** O que as telas precisam saber, a partir do conteúdo e do progresso. */
export function montarMissoes(semanas: SemanaDeMissoes[], estado?: EstadoMissoes) {
  const andamentos = (estado?.andamentos ?? [])
    .flatMap((a): MissaoNoProjeto[] => {
      const s = semanas.find((x) => x.missoes.some((m) => m.id === a.missao));
      const missao = s?.missoes.find((m) => m.id === a.missao);
      return s && missao ? [{ ...a, semana: s.numero, missao }] : [];
    })
    .sort((a, b) => b.mexeu.localeCompare(a.mexeu)); // a última em que ele mexeu vem primeiro
  const trilha = semanas.flatMap((s) => s.missoes);
  const terminada = (id: string) => andamentos.some((a) => a.missao.id === id && a.terminou);
  const semanaDe = (id: string) => semanas.find((s) => s.missoes.some((m) => m.id === id));
  return {
    semanas,
    andamentos,
    terminada,
    semanaDe,
    /** Muda quando um passo fecha, em qualquer projeto. */
    marco: andamentos.map((a) => `${a.projetoId}:${a.missao.id}:${a.feitos.length}`).sort().join(" "),
    /** As que dá para continuar já. */
    emAndamento: andamentos.filter((a) => a.aberta && !a.terminou),
    doProjeto: (id?: string) => andamentos.find((a) => a.projetoId === id && a.aberta),
    achar: (id: string) => trilha.find((m) => m.id === id),
    /** A primeira da trilha ainda não terminada; com `depois`, só as que vêm depois dela. */
    proxima: (depois?: string) => trilha.slice(depois ? trilha.findIndex((m) => m.id === depois) + 1 : 0).find((m) => m.disponivel && !terminada(m.id)),
    /** A missão continua o projeto da anterior da mesma semana (mesmo modelo): é ele que a tela sugere. */
    projetoAnterior(id: string): string | undefined {
      const irmas = semanaDe(id)?.missoes ?? [];
      const antes = irmas.slice(0, irmas.findIndex((m) => m.id === id)).filter((m) => m.modelo === irmas.find((x) => x.id === id)?.modelo);
      return andamentos.find((a) => antes.some((m) => m.id === a.missao.id))?.projetoId;
    },
  };
}
export type Missoes = ReturnType<typeof useMissoes>;

export function useMissoes() {
  const [semanas, setSemanas] = useState<SemanaDeMissoes[]>([]);
  const [estado, setEstado] = useState<EstadoMissoes>();
  // O servidor é quem guarda a escolha do guia; a cópia daqui só evita a tela piscar ao abrir.
  const [guia, setGuia] = useState(() => lerGuia(localStorage.getItem("guia")));
  const temSemanas = useRef(false);
  useEffect(
    () =>
      ouvirMissoes((m) => {
        setEstado(m);
        setGuia(m.guia);
        localStorage.setItem("guia", m.guia ? "com" : "sem");
        if (temSemanas.current) return;
        temSemanas.current = true;
        void api<{ semanas: SemanaDeMissoes[] }>("GET", "/missoes").then((r) => (r.ok ? setSemanas(r.dados.semanas) : (temSemanas.current = false)));
      }),
    [],
  );
  const mudarGuia = useCallback((ligado: boolean) => {
    setGuia(ligado);
    void post("/missoes/guia", { ligado }).then((ok) => ok || setGuia(!ligado));
  }, []);
  const vista = useMemo(() => montarMissoes(semanas, estado), [semanas, estado]);
  return {
    ...vista,
    carregou: semanas.length > 0 && !!estado,
    guia,
    mudarGuia,
    /** Começa num projeto novo (nome e IA) ou num que já existe; também volta a uma já começada. Devolve o projeto. */
    async comecar(corpo: { missao: string; projetoId?: string; nome?: string; provedor?: string }): Promise<string | undefined> {
      const r = await api<{ projetoId: string }>("POST", "/missoes/comecar", corpo);
      if (r.ok) return r.dados.projetoId;
      mostrarErro(r.erro);
      return undefined;
    },
    marcar: (m: MissaoNoProjeto, passo: number) => post("/missoes/marcou", { projetoId: m.projetoId, missao: m.missao.id, passo: passo + 1 }),
  };
}

/** Conta ao motor onde o aluno está no projeto: é a prova dos passos que pedem para abrir algo. */
export const abriuNoProjeto = (projetoId: string, onde: "projeto" | "painel" | "codigo" | "historico") => void api("POST", "/missoes/abriu", { projetoId, onde });

/** O exemplo da Oficina: nada é conferido nem gravado. */
export function useMissaoExemplo() {
  const [passo, setPasso] = useState(0);
  const missao = MISSAO_EXEMPLO;
  return { missao, passo, irPara: (n: number) => setPasso(passoValido(missao, n)), feitos: [] as number[], exercicios: EXERCICIOS_EXEMPLO };
}
export type MissaoNaTela = ReturnType<typeof useMissaoExemplo>;
