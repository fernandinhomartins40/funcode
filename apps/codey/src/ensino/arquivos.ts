// Os arquivos de um projeto vistos pelo Codey: a prévia, o Painel e o Código passam todos por aqui. O projeto é dado não
// confiável: nada oculto, nada de segredo, nada fora da pasta (nem por atalho, junção, nome curto ou link físico).
import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, ftruncateSync, openSync, readSync, writeSync } from "node:fs";
import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { isAbsolute, join, relative, sep } from "node:path";

const EXTENSOES = /\.(html?|css|m?js|json|png|jpe?g|gif|webp|avif|svg|ico|mp3|wav|ogg|m4a|mp4|webm|woff2?|ttf|otf|txt|md|csv|xml|webmanifest|pdf|wasm)$/i;
const TEXTOS = /\.(html?|css|m?js|json|svg|txt|md|csv|xml|webmanifest)$/i;
/** Nomes que costumam guardar chave, mesmo com extensão comum. */
export const COM_SEGREDO = /^(client_secret.*|service[-_]?account.*|.*[-_.]?(credentials?|secrets?|segredos?|senhas?|tokens?)|auth)\.(json|txt|md|csv|xml)$/i;
const DISPOSITIVO = /^(con|prn|aux|nul|(com|lpt)[0-9¹²³]) *(\.|$)/i;
export const MAXIMO_DE_ARQUIVOS = 500;
export const MAXIMO_SERVIDO = 50 * 1024 * 1024;

export const parteBoa = (p: string) => !!p && !p.startsWith(".") && !/[\\:*?"<>|\u0000-\u001f]/.test(p) && !/[. ]$/.test(p) && !DISPOSITIVO.test(p);
/** Caminho relativo ao projeto, com "/", que dá para mostrar e servir. */
export function caminhoPermitido(relativo: string): boolean {
  const partes = relativo.split("/");
  const nome = partes.at(-1)!;
  return relativo.length <= 260 && partes.every(parteBoa) && EXTENSOES.test(nome) && !COM_SEGREDO.test(nome);
}

/**
 * O caminho real no disco de um arquivo do projeto, ou undefined. Depois de seguir atalhos e de abrir nomes curtos, o
 * arquivo precisa continuar dentro da pasta, passar pelas mesmas regras e ter um nome só (link físico pode vir de fora).
 */
export async function arquivoReal(pasta: string, relativo: string): Promise<{ caminho: string; tamanho: number } | undefined> {
  if (!caminhoPermitido(relativo)) return undefined;
  try {
    const raiz = await realpath(pasta);
    const caminho = await realpath(join(pasta, ...relativo.split("/")));
    const dentro = relative(raiz, caminho);
    if (!dentro || isAbsolute(dentro) || !caminhoPermitido(dentro.split(sep).join("/"))) return undefined;
    const info = await stat(caminho); // antes de abrir: um pipe travaria a abertura
    return info.isFile() && info.nlink <= 1 && info.size <= MAXIMO_SERVIDO ? { caminho, tamanho: info.size } : undefined;
  } catch {
    return undefined;
  }
}

/** Texto do arquivo, em UTF-8 ou UTF-16 (o PowerShell grava assim). Outra codificação devolve undefined: não se regrava. */
export function decodificar(bytes: Buffer): { texto: string; codificar: (novo: string) => Buffer } | undefined {
  const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe;
  const bom = !utf16 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  const marca = bytes.subarray(0, utf16 ? 2 : bom ? 3 : 0);
  try {
    const texto = new TextDecoder(utf16 ? "utf-16le" : "utf-8", { fatal: true, ignoreBOM: true }).decode(bytes.subarray(marca.length));
    return { texto, codificar: (novo) => Buffer.concat([marca, Buffer.from(novo, utf16 ? "utf16le" : "utf8")]) };
  } catch {
    return undefined;
  }
}
export const marcaDe = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex").slice(0, 16);

export async function lerTexto(pasta: string, relativo: string, maximo: number): Promise<{ texto: string; marca: string } | undefined> {
  const a = await arquivoReal(pasta, relativo);
  if (!a || a.tamanho > maximo) return undefined;
  try {
    const bytes = await readFile(a.caminho);
    const d = decodificar(bytes);
    return d && { texto: d.texto, marca: marcaDe(bytes) };
  } catch {
    return undefined; // em uso neste instante: tenta de novo na próxima
  }
}

/** No Windows, abre sem deixar mais ninguém ler ou gravar até fechar (UV_FS_O_EXLOCK do libuv). */
const SO_MEU = process.platform === "win32" ? 0x10000000 : 0;
const OCUPADO = new Set(["EBUSY", "EPERM", "EACCES"]);

/**
 * Muda um arquivo sem perder a edição de ninguém: com o arquivo travado, lê o que está lá agora, muda e grava. Quem estiver
 * gravando (IA, editor) faz a gente esperar; nunca se escreve por cima de um conteúdo que não foi lido.
 */
export async function mudarArquivo(pasta: string, relativo: string, maximo: number, mudar: (texto: string, marca: string) => string): Promise<boolean> {
  for (let vez = 0; ; vez++) {
    const a = await arquivoReal(pasta, relativo);
    if (!a) return false;
    let fd: number | undefined;
    try {
      fd = openSync(a.caminho, constants.O_RDWR | SO_MEU);
      const tamanho = fstatSync(fd).size;
      if (tamanho > maximo) return false;
      const bytes = Buffer.alloc(tamanho);
      readSync(fd, bytes, 0, tamanho, 0);
      const d = decodificar(bytes);
      if (!d) return false;
      const novo = mudar(d.texto, marcaDe(bytes));
      if (novo !== d.texto) {
        const saida = d.codificar(novo);
        writeSync(fd, saida, 0, saida.length, 0);
        ftruncateSync(fd, saida.length);
      }
      return true;
    } catch (e) {
      if (!OCUPADO.has((e as NodeJS.ErrnoException).code ?? "") || vez >= 40) throw e;
    } finally {
      if (fd !== undefined) closeSync(fd);
    }
    await new Promise((r) => setTimeout(r, 50));
  }
}

async function percorrer(pasta: string, cada: (relativo: string) => Promise<void>): Promise<void> {
  let restam = MAXIMO_DE_ARQUIVOS;
  async function pastaDentro(prefixo: string, nivel: number): Promise<void> {
    const itens = await readdir(join(pasta, prefixo), { withFileTypes: true }).catch(() => []);
    for (const i of itens.sort((a, b) => a.name.localeCompare(b.name))) {
      if (restam <= 0) return;
      const rel = prefixo ? `${prefixo}/${i.name}` : i.name;
      // Atalho e junção não são seguidos; node_modules não é do aluno.
      if (i.isDirectory() && nivel < 6 && parteBoa(i.name) && i.name !== "node_modules") await pastaDentro(rel, nivel + 1);
      else if (i.isFile() && caminhoPermitido(rel)) restam--, await cada(rel);
    }
  }
  await pastaDentro("", 0);
}

/** Os arquivos de texto que a vista Código mostra. */
export async function listarArquivos(pasta: string): Promise<string[]> {
  const lista: string[] = [];
  await percorrer(pasta, async (rel) => void (TEXTOS.test(rel) && (await arquivoReal(pasta, rel)) && lista.push(rel)));
  return lista;
}

/** Muda quando qualquer arquivo que a prévia serve muda: é o que faz a tela atualizar. */
export async function versaoDaPasta(pasta: string): Promise<string> {
  const h = createHash("sha1");
  await percorrer(pasta, async (rel) => {
    const i = await stat(join(pasta, ...rel.split("/"))).catch(() => undefined);
    h.update(`${rel}\0${i?.mtimeMs}\0${i?.size}\n`);
  });
  return h.digest("hex").slice(0, 16);
}
