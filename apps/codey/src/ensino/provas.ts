// A prova `arquivo-contem`: procura um texto, letra por letra, num arquivo de dentro do projeto. Só leitura.
import { createHash } from "node:crypto";
import { open, realpath, stat } from "node:fs/promises";
import { isAbsolute, join, relative, sep } from "node:path";
import { arquivoDoProjeto } from "../contratos/index.js";

/** Arquivo maior que isto não é lido: o que um aluno edita à mão fica bem abaixo. */
export const MAXIMO_LIDO = 1024 * 1024;

/**
 * Se o texto está no arquivo, devolve a marca (hash) do conteúdo; senão, undefined. O caminho REAL, depois de seguir os
 * atalhos, precisa continuar dentro do projeto e ser um arquivo comum que o contrato aceitaria: um atalho não leva a
 * prova para fora da pasta nem para um arquivo de segredo.
 */
export async function acharTexto(pasta: string, arquivo: string, texto: string): Promise<string | undefined> {
  if (!arquivoDoProjeto.safeParse(arquivo).success) return undefined;
  let aberto;
  try {
    const raiz = await realpath(pasta);
    const real = await realpath(join(pasta, ...arquivo.split("/")));
    const dentro = relative(raiz, real);
    if (!dentro || isAbsolute(dentro) || !arquivoDoProjeto.safeParse(dentro.split(sep).join("/")).success) return undefined;
    if (!(await stat(real)).isFile()) return undefined; // antes de abrir: um pipe travaria a abertura
    aberto = await open(real, "r");
    const info = await aberto.stat();
    if (!info.isFile() || info.size > MAXIMO_LIDO) return undefined;
    // Lê até o limite mesmo que o arquivo cresça depois de medido.
    const buffer = Buffer.alloc(info.size);
    const { bytesRead } = await aberto.read(buffer, 0, info.size, 0);
    const lido = buffer.subarray(0, bytesRead);
    // O PowerShell do Windows grava em UTF-16 quando o comando usa ">".
    const conteudo = lido[0] === 0xff && lido[1] === 0xfe ? lido.toString("utf16le") : lido.toString("utf8");
    return conteudo.includes(texto) ? createHash("sha256").update(lido).digest("hex") : undefined;
  } catch {
    return undefined; // não existe, sem acesso ou em uso: o passo só continua aberto
  } finally {
    await aberto?.close().catch(() => {});
  }
}
