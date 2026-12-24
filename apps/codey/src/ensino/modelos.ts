// Com o que a pasta de uma missão começa. É aqui que a E2 põe os modelos completos (`quiz`, `jogo-nave`, ajustes.js e
// painel.json): um modelo que não está nesta lista ainda não abre, e a tela diz isso.
// O `pagina` começa vazio de propósito: na semana 1 é o aluno que pede o index.html. Se um dia vier com arquivo, o que já
// estiver no modelo não fecha passo nenhum (progresso.ts guarda o que existia antes de começar).
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { arquivoDoProjeto, type Missao } from "../contratos/index.js";

type Modelo = Missao["modelo"];
/** Caminho dentro do projeto, com "/", e o conteúdo. */
export type ArquivosDoModelo = Record<string, string>;

const MODELOS: Partial<Record<Modelo, ArquivosDoModelo>> = { pagina: {} };

export const temModelo = (m: Modelo) => Object.hasOwn(MODELOS, m);

/** Copia o modelo para a pasta nova. Nunca escreve por cima de um arquivo que já existe. */
export function copiarModelo(m: Modelo, pasta: string, modelos: typeof MODELOS = MODELOS): void {
  const arquivos = Object.hasOwn(modelos, m) ? modelos[m]! : undefined;
  if (!arquivos) throw new Error(`Modelo ${m} ainda não existe.`);
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const destino = join(pasta, ...arquivoDoProjeto.parse(nome).split("/"));
    mkdirSync(dirname(destino), { recursive: true });
    writeFileSync(destino, conteudo, { flag: "wx" });
  }
}
