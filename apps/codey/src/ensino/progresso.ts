// O progresso das missões no disco: por projeto, missão, versão e passo, em data/missoes.json, com uma cópia ao lado.
// Cada gravação troca o arquivo inteiro de uma vez (gravarAtomico): fechar o app ou faltar luz deixa o antes ou o depois,
// nunca um pedaço. Arquivo estragado é guardado à parte e a cópia assume. Nada aqui mexe na pasta do projeto.
import { copyFileSync, existsSync } from "node:fs";
import { z } from "zod";
import { gravarAtomico, lerJsonDeDados } from "../config.js";
import { idMissao, MAXIMO_PASSOS } from "../contratos/index.js";

const passoFeito = z.object({
  em: z.iso.datetime(),
  comGuia: z.boolean(),
  /** Já entrou na fila do portal: não entra de novo. */
  naFila: z.literal(true).optional(),
});
const registro = z.object({
  versao: z.int().min(1).max(9999),
  comecou: z.iso.datetime(),
  terminou: z.iso.datetime().optional(),
  /** Uma marca por passo, para reconhecer o mesmo passo numa versão nova da missão. */
  marcas: z.array(z.string()).max(MAXIMO_PASSOS),
  /** Pelo número do passo, a partir de 1. Só ganha itens: passo feito não se desfaz. */
  feitos: z.record(z.string().regex(/^([1-9]|1\d|20)$/), passoFeito),
  /** Arquivo que já tinha o texto antes de a missão começar, com a marca do conteúdo: só vale depois de mudar. */
  antes: z.record(z.string(), z.string()),
  /** Commits que já contaram, ou que são de antes da missão. */
  envios: z.array(z.string()),
  /** Valor de cada constante do ajustes.js que algum passo quer ver mudar, como estava (JSON). */
  valores: z.record(z.string(), z.string()).optional(),
});
const doProjeto = z.object({
  /** A missão que o projeto mostra. */
  atual: idMissao,
  mexeu: z.iso.datetime(),
  /** Um registro por versão, o de agora por último: o das versões antigas fica guardado. */
  missoes: z.record(idMissao, z.array(registro).min(1)),
});
export type PassoGuardado = z.infer<typeof passoFeito>;
export type Registro = z.infer<typeof registro>;
export type DoProjeto = z.infer<typeof doProjeto>;
export interface Progresso {
  guia: boolean;
  /** Pelo id do projeto no painel. */
  projetos: Record<string, DoProjeto>;
  /** Pela pasta, em minúsculas: projeto que saiu do painel, ou que ainda está sendo criado. */
  fora: Record<string, DoProjeto>;
}

type Lido = { dados: Progresso; inteiro: boolean };
/** Lê o que der: um projeto estragado não leva os outros junto. */
function ler(arquivo: string): Lido | undefined {
  const havia = existsSync(arquivo);
  const bruto = lerJsonDeDados(arquivo) as Record<string, unknown> | undefined;
  const vazio: Progresso = { guia: true, projetos: {}, fora: {} };
  if (bruto === undefined) return havia ? { dados: vazio, inteiro: false } : undefined;
  let inteiro = true;
  const lista = (x: unknown): Record<string, DoProjeto> => {
    if (typeof x !== "object" || x === null || Array.isArray(x)) return (inteiro = false), {};
    return Object.fromEntries(
      Object.entries(x).flatMap(([chave, v]) => {
        const r = doProjeto.safeParse(v);
        if (r.success && r.data.missoes[r.data.atual]) return [[chave, r.data]];
        inteiro = false;
        return [];
      }),
    );
  };
  const dados = { guia: bruto?.guia !== false, projetos: lista(bruto?.projetos), fora: lista(bruto?.fora) };
  if (!inteiro) {
    try {
      copyFileSync(arquivo, `${arquivo}.corrompido-${new Date().toISOString().replace(/[:.]/g, "-")}`);
    } catch {
      // sem a cópia do estragado, segue com o que deu para ler
    }
  }
  return { dados, inteiro };
}

export function abrirProgresso(arquivo: string) {
  const reserva = `${arquivo}.copia`;
  const principal = ler(arquivo);
  const copia = principal?.inteiro ? undefined : ler(reserva);
  let dados: Progresso = (principal?.inteiro ? principal : copia?.inteiro ? copia : (principal ?? copia))?.dados ?? { guia: true, projetos: {}, fora: {} };

  return {
    ler: (): Readonly<Progresso> => dados,
    /** Muda uma cópia, grava e só então passa a valer. Se o disco recusar, lança e tudo fica como estava. */
    mudar<T>(f: (p: Progresso) => T): T {
      const novo = structuredClone(dados);
      const r = f(novo);
      const texto = JSON.stringify(novo);
      gravarAtomico(arquivo, texto);
      dados = novo;
      try {
        gravarAtomico(reserva, texto);
      } catch (e) {
        console.error(`[missões] a cópia do progresso não foi gravada: ${(e as NodeJS.ErrnoException).code}`);
      }
      return r;
    },
  };
}
