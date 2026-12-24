// Os modelos de projeto: arquivos simples em apps/codey/modelos/<nome>, copiados para a pasta nova. São scripts comuns
// (sem import nem export), para abrirem na prévia, publicados e também com dois cliques: módulo não carrega em file://.
//
// O `pagina` de uma MISSÃO começa vazio de propósito: na semana 1 é o aluno que pede o index.html. Os arquivos da pasta
// modelos/pagina valem para quem cria um projeto "a partir de um modelo", fora de missão.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { RAIZ } from "../config.js";
import { arquivoDoProjeto, type Missao } from "../contratos/index.js";

type Modelo = Missao["modelo"];
/** Caminho dentro do projeto, com "/", e o conteúdo. */
export type ArquivosDoModelo = Record<string, string | Buffer>;

export const PRONTOS = ["pagina", "quiz", "jogo-nave"] as const satisfies readonly Modelo[];

function ler(modelo: string): ArquivosDoModelo | undefined {
  const raiz = join(RAIZ, "modelos", modelo);
  if (!existsSync(raiz)) return undefined;
  const arquivos: ArquivosDoModelo = {};
  const percorrer = (pasta: string) => {
    for (const i of readdirSync(pasta, { withFileTypes: true })) {
      const caminho = join(pasta, i.name);
      if (i.isDirectory()) percorrer(caminho);
      else arquivos[relative(raiz, caminho).split(sep).join("/")] = readFileSync(caminho);
    }
  };
  percorrer(raiz);
  return arquivos;
}

const pronto = (m: string): m is (typeof PRONTOS)[number] => (PRONTOS as readonly string[]).includes(m);
export const temModelo = (m: Modelo) => pronto(m);

/** Com o que a pasta de uma missão começa. */
export const arquivosDaMissao = (m: Modelo): ArquivosDoModelo | undefined => (m === "pagina" ? {} : pronto(m) ? ler(m) : undefined);
/** O modelo completo, para começar um projeto sem missão. */
export const arquivosCompletos = (m: unknown): ArquivosDoModelo | undefined => (typeof m === "string" && pronto(m) ? ler(m) : undefined);

/** Copia o modelo para a pasta nova. Nunca escreve por cima de um arquivo que já existe. */
export function copiarModelo(m: Modelo, pasta: string, arquivos: ArquivosDoModelo | undefined = arquivosDaMissao(m)): void {
  if (!arquivos) throw new Error(`Modelo ${m} ainda não existe.`);
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const destino = join(pasta, ...arquivoDoProjeto.parse(nome).split("/"));
    mkdirSync(dirname(destino), { recursive: true });
    writeFileSync(destino, conteudo, { flag: "wx" });
  }
}
