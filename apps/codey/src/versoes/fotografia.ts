// A fotografia da pasta: o que uma versão feita agora levaria, sem mexer em nada do projeto. É dela que saem o resumo da
// tela, a versão salva e o "guardado" de antes de voltar.
import { existsSync, lstatSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { nomeDeSegredo, procurarSegredos } from "../orquestra/segredos.js";
import { ErroVersao, lerSePuder, partesNulas, texto, type Repo, SemRepositorio } from "./git-seguro.js";
import type { Achado, Mudanca } from "./tipos.js";

export const VAZIA = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"; // a árvore sem nada, igual em todo repositório
const ZEROS = "0".repeat(40);
/** Arquivos novos demais: quase sempre é a pasta errada ou uma biblioteca que não devia entrar. */
const MAXIMO_NOVOS = 5000;
/** O GitHub recusa arquivo com mais de 100 MB. */
const MAXIMO_ARQUIVO = 100 * 1024 * 1024;

export const GITIGNORE = `# Feito pelo Codey: o que não entra nas versões
.env
.env.*
!.env.example
!.env.exemplo
*.pem
*.key
node_modules/
dist/
.DS_Store
Thumbs.db
desktop.ini
`;

export interface Cabeca {
  ramo: string; // "main"
  commit?: string; // sem ele, ainda não há versão
}

/** O ramo e a última versão. Lança se o repositório está no meio de algo que só quem começou termina. */
export async function cabecaDe(r: Repo): Promise<Cabeca> {
  if (!r.git) return { ramo: "main" };
  if (["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply", "BISECT_LOG"].some((x) => existsSync(join(r.git!, x))))
    throw new SemRepositorio("no-meio", "O Git deste projeto está no meio de uma junção de versões. Peça à IA para terminar ou desistir dela e volte aqui.");
  const simbolo = await r.dele(["symbolic-ref", "-q", "HEAD"]);
  const ref = texto(simbolo.saida);
  if (simbolo.codigo !== 0 || !ref.startsWith("refs/heads/")) throw new SemRepositorio("sem-ramo", "O projeto está parado em uma versão antiga, fora do ramo principal. Peça à IA para voltar ao ramo main.");
  const commit = await commitDe(r, ref);
  return { ramo: ref.slice("refs/heads/".length), ...(commit && { commit }) };
}
export async function commitDe(r: Repo, ref: string): Promise<string | undefined> {
  if (!r.git) return undefined;
  const v = await r.dele(["rev-parse", "-q", "--verify", "--end-of-options", `${ref}^{commit}`]);
  return v.codigo === 0 ? texto(v.saida) : undefined;
}
export const semTrava = (r: Repo): void => {
  if (r.git && existsSync(join(r.git, "index.lock"))) throw new ErroVersao(409, "Outro programa está usando o Git deste projeto. Espere ele terminar e tente de novo.");
};

export interface Fotografia {
  arvore: string;
  /** Índice temporário que descreve esta árvore. */
  indice: string;
  soAqui: string[];
  outroGit: string[];
  /** O .gitignore ainda não existe na pasta: a versão leva o do Codey. */
  criaIgnorar: boolean;
}

/** O próprio caminho ou uma pasta dele é atalho ou junção do Windows: levaria arquivo de fora do projeto. */
function porAtalho(raiz: string, caminho: string, vistas: Map<string, boolean>): boolean {
  const pasta = dirname(caminho);
  if (pasta === ".") return false;
  const sabida = vistas.get(pasta);
  if (sabida !== undefined) return sabida;
  const atalho = porAtalho(raiz, pasta, vistas) || !!lstatSync(join(raiz, pasta), { throwIfNoEntry: false })?.isSymbolicLink();
  vistas.set(pasta, atalho);
  return atalho;
}

let quantas = 0;
export async function fotografar(r: Repo, commit: string | undefined): Promise<Fotografia> {
  if (/filter\s*=\s*lfs/.test(lerSePuder(join(r.raiz, ".gitattributes")) ?? "")) throw new SemRepositorio("erro", "Este projeto guarda arquivos grandes com o Git LFS, que o Codey ainda não salva. Peça à IA para salvar as versões.");
  const indice = join(r.temporaria, `indice-${++quantas}`);
  const env = { GIT_INDEX_FILE: indice };
  await r.limpo(["read-tree", ...(commit ? [commit] : ["--empty"])], { env });
  if (commit) await r.limpo(["add", "-u", "--", "."], { env });
  const excluir = r.git ? join(r.git, "info", "exclude") : "";
  const achados = partesNulas(
    await r.limpo(["ls-files", "-z", "--others", "--exclude-standard", ...(excluir && existsSync(excluir) ? [`--exclude-from=${excluir}`] : []), "--exclude=node_modules/", "--exclude=.codey/"], { env }),
  );
  const outroGit = achados.filter((x) => x.endsWith("/"));
  const vistas = new Map<string, boolean>();
  const arquivos = achados.filter((x) => !x.endsWith("/") && !porAtalho(r.raiz, x, vistas));
  const soAqui = arquivos.filter(nomeDeSegredo);
  const novos = arquivos.filter((x) => !nomeDeSegredo(x));
  if (novos.length > MAXIMO_NOVOS) throw new SemRepositorio("pasta-grande", `São ${novos.length.toLocaleString("pt-BR")} arquivos novos. Confira se a pasta é só deste projeto, ou peça à IA um .gitignore para o que não é seu.`);
  if (novos.length) await r.limpo(["add", "--pathspec-from-file=-", "--pathspec-file-nul"], { env, entrada: novos.join("\0") });
  const criaIgnorar = !lstatSync(join(r.raiz, ".gitignore"), { throwIfNoEntry: false });
  if (criaIgnorar) {
    const sha = texto(await r.limpo(["hash-object", "-w", "--stdin"], { entrada: GITIGNORE }));
    await r.limpo(["update-index", "--add", "--cacheinfo", `100644,${sha},.gitignore`], { env });
  }
  return { arvore: texto(await r.limpo(["write-tree"], { env })), indice, soAqui, outroGit, criaIgnorar };
}

// ---------- O que mudou entre duas árvores ----------

export interface Item extends Mudanca {
  de: string; // conteúdo antes; zeros se não havia
  para: string;
  modo: string;
}
/** A saída `--raw -z` do Git: ":modo modo antes depois letra" e, em seguida, o caminho. */
export function lerBruto(partes: string[]): Item[] {
  const itens: Item[] = [];
  for (let i = 0; i + 1 < partes.length; i += 2) {
    const [, modo = "", de = "", para = "", letra = ""] = /^:\d+ (\d+) ([0-9a-f]+) ([0-9a-f]+) (\w)/.exec(partes[i]!) ?? [];
    if (!letra) throw new Error("saída do Git fora do formato");
    itens.push({ caminho: partes[i + 1]!, como: letra === "A" ? "novo" : letra === "D" ? "apagado" : "mudado", de, para, modo });
  }
  return itens;
}
export const comparar = async (r: Repo, antes: string, depois: string): Promise<Item[]> =>
  lerBruto(partesNulas(await r.limpo(["diff-tree", "-r", "-z", "--raw", "--no-abbrev", "--no-renames", antes, depois])));

// ---------- Barreira de segredos: o conteúdo que o Git vai levar ----------

export interface Conferir {
  caminho: string;
  para: string;
  modo: string;
  versao?: string;
}
/** Lança se não conseguir ler tudo: conferência que falhou nunca vale como "limpo". */
export async function conferirConteudo(r: Repo, itens: Conferir[]): Promise<Achado[]> {
  const achados: Achado[] = [];
  const por = new Map<string, Conferir[]>();
  for (const i of itens) {
    if (i.para === ZEROS || i.modo === "160000") continue; // apagado, ou só a referência a outro repositório
    if (nomeDeSegredo(i.caminho)) {
      if (!achados.some((a) => a.arquivo === i.caminho)) achados.push({ arquivo: i.caminho, linha: 0, tipo: "arquivo de segredo", amostra: "", ...(i.versao && { versao: i.versao }) });
      continue;
    }
    por.set(i.para, [...(por.get(i.para) ?? []), i]);
  }
  const ids = [...por.keys()];
  const tamanhos = new Map<string, number>();
  if (ids.length) {
    for (const l of texto(await r.limpo(["cat-file", "--batch-check"], { entrada: `${ids.join("\n")}\n` })).split("\n")) {
      const [, id, n] = /^([0-9a-f]{40}) blob (\d+)$/.exec(l.trim()) ?? [];
      if (id) tamanhos.set(id, Number(n));
    }
  }
  if (ids.some((id) => !tamanhos.has(id))) throw new ErroVersao(500, "Não consegui conferir todos os arquivos. Nada foi salvo nem enviado.");
  const grande = ids.find((id) => tamanhos.get(id)! > MAXIMO_ARQUIVO);
  if (grande) throw new ErroVersao(409, `O arquivo ${por.get(grande)![0]!.caminho} tem mais de 100 MB, e o GitHub não aceita. Tire o arquivo da pasta ou peça à IA para colocá-lo no .gitignore.`);
  // Em lotes, para um projeto cheio de figuras não ir inteiro para a memória.
  for (let i = 0; i < ids.length; ) {
    const lote: string[] = [];
    for (let soma = 0; i < ids.length && (!lote.length || soma + tamanhos.get(ids[i]!)! < 32 * 1024 * 1024); i++) lote.push(ids[i]!), (soma += tamanhos.get(ids[i]!)!);
    const lido = await r.limpo(["cat-file", "--batch"], { entrada: `${lote.join("\n")}\n` });
    let onde = 0;
    for (const id of lote) {
      const fim = lido.indexOf(10, onde);
      if (fim < 0 || lido.subarray(onde, fim).toString("latin1") !== `${id} blob ${tamanhos.get(id)}`) throw new ErroVersao(500, "Não consegui conferir todos os arquivos. Nada foi salvo nem enviado.");
      const bytes = lido.subarray(fim + 1, fim + 1 + tamanhos.get(id)!);
      if (bytes.length !== tamanhos.get(id)) throw new ErroVersao(500, "Não consegui conferir todos os arquivos. Nada foi salvo nem enviado.");
      onde = fim + 2 + tamanhos.get(id)!;
      const { caminho, versao } = por.get(id)![0]!;
      for (const a of await procurarSegredos(caminho, bytes)) achados.push({ ...a, ...(versao && { versao }) });
    }
  }
  return achados;
}

/** Tudo que o GitHub ainda não tem: cada arquivo de cada versão (o segredo apagado depois também vai) e as frases. */
export async function conferirVersoes(r: Repo, ate: string, desde?: string): Promise<Achado[]> {
  const faixa = [ate, ...(desde ? [`^${desde}`] : [])];
  const ids = texto(await r.limpo(["rev-list", ...faixa])).split("\n").filter(Boolean);
  if (!ids.length) return [];
  const frases = new Map<string, string>();
  const achados: Achado[] = [];
  for (const x of partesNulas(await r.limpo(["rev-list", "--no-commit-header", "--format=%H%n%an%n%ae%n%cn%n%ce%n%B%x00", ...faixa]))) {
    const [id = "", , , , , ...corpo] = x.trimStart().split("\n");
    frases.set(id, (corpo[0] ?? "").slice(0, 100));
    for (const a of await procurarSegredos("(frase da versão)", Buffer.from(x.trimStart().slice(41)))) achados.push({ ...a, linha: 0, versao: "(a frase tem um segredo)" });
  }
  if (ids.some((id) => !frases.has(id))) throw new ErroVersao(500, "Não consegui conferir todas as versões. Nada foi enviado.");
  const partes = partesNulas(await r.limpo(["diff-tree", "--stdin", "-r", "-m", "--root", "-z", "--raw", "--no-abbrev", "--no-renames"], { entrada: `${ids.join("\n")}\n`, limiteMs: 180_000 }));
  const itens: Conferir[] = [];
  let versao = "";
  for (let i = 0; i < partes.length; i++) {
    const id = /^([0-9a-f]{40})\b/.exec(partes[i]!)?.[1];
    if (id) versao = frases.get(id) ?? "";
    else itens.push({ ...lerBruto([partes[i]!, partes[++i] ?? ""])[0]!, versao });
  }
  return [...achados, ...(await conferirConteudo(r, itens))];
}

// ---------- Gravar uma versão ----------

export async function gravarCommit(r: Repo, arvore: string, pais: string[], frase: string): Promise<string> {
  const quem = await r.limpoCru(["config", "--get", "user.email"]);
  const nome = await r.limpoCru(["config", "--get", "user.name"]);
  const config = quem.codigo === 0 && nome.codigo === 0 ? [] : ["user.name=Codey", "user.email=codey@localhost"];
  return texto(await r.limpo(["commit-tree", ...pais.flatMap((p) => ["-p", p]), "-F", "-", arvore], { entrada: `${frase}\n`, config }));
}
/** Só move o ramo se ele ainda estiver onde estava: versão feita no meio por outro programa não é perdida. */
export async function moverRamo(r: Repo, c: Cabeca, novo: string, motivo: string): Promise<void> {
  const v = await r.dele(["update-ref", "-m", motivo, `refs/heads/${c.ramo}`, novo, c.commit ?? ZEROS]);
  if (v.codigo !== 0) throw new ErroVersao(409, "O projeto ganhou uma versão enquanto eu trabalhava, ou outro programa está usando o Git. Nada mudou. Tente de novo.");
}
/** O índice do projeto passa a descrever a versão nova. Se não der, o Git só vai mostrar diferenças que não existem. */
export async function trocarIndice(r: Repo, commit: string): Promise<void> {
  const v = await r.dele(["read-tree", commit]);
  if (v.codigo !== 0) console.error("[versões] o índice do projeto não foi atualizado");
}
export function escreverIgnorar(r: Repo): void {
  try {
    writeFileSync(join(r.raiz, ".gitignore"), GITIGNORE, { flag: "wx" });
  } catch {
    // já existe, ou a pasta não deixa gravar: a versão leva o dela do mesmo jeito
  }
}
