// O que se tira de uma fala além do que os contratos já tiram (bloco de código e caminho).
// É por formato: um segredo sem formato nenhum, ou código contado em frase, passa. A tela do Codey avisa disso.
import { basename } from "node:path";
import { homedir } from "node:os";
import { ocultarSegredos } from "../sessoes.js";

const PARECE_CODIGO = [
  /[;{]$/,
  /^[})\]]+[;,)]*$/,
  /=>/,
  /^<\/?[A-Za-z!][^>]*>/,
  /^(?:const|let|var|import|export|function|class|def|async|await|#include|package|using)\s.*[({='";:]/,
  /^(?:if|for|while|switch|catch)\s*\(.*\)/,
  /^[\w.$\]["']+\s*(?:[+\-*/]?=)\s*.+;$/,
  /^[\w.$]+\(.*\);?$/,
  /^["'][\w-]+["']\s*:\s*.+,?$/,
];

/** Duas ou mais linhas seguidas com cara de código, fora de um bloco marcado, viram um aviso só. */
function semCodigoSolto(texto: string): string {
  const saida: string[] = [];
  let trecho: string[] = [];
  const fechar = () => {
    const codigo = trecho.filter((l) => l.trim()).length >= 2;
    if (codigo) {
      saida.push("[código no PC]");
      // Linha vazia no fim do trecho é da conversa, não do código.
      trecho = trecho.slice(trecho.map((l) => !!l.trim()).lastIndexOf(true) + 1);
    }
    saida.push(...trecho);
    trecho = [];
  };
  for (const l of texto.split(/\r?\n/)) {
    const t = l.trim();
    if (PARECE_CODIGO.some((x) => x.test(t)) || (trecho.length && (!t || /^\s{2,}\S/.test(l)))) trecho.push(l);
    else {
      fechar();
      saida.push(l);
    }
  }
  fechar();
  return saida.join("\n");
}

/** Nome da pessoa no Windows, só quando não é uma palavra que caberia na conversa ("jogo", "ana"). */
function semUsuario(texto: string): string {
  for (const nome of new Set([process.env.USERNAME ?? "", basename(homedir())]))
    if (nome.length >= 4 && /[\d._-]/.test(nome)) texto = texto.replace(new RegExp(`(?<![\\p{L}\\d])${nome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\d])`, "giu"), "[usuário do PC]");
  return texto;
}

export function prepararFala(original: string): string {
  const texto = ocultarSegredos(original)
    .replace(/\b(?:file|[A-Za-z])%3A(?:%5C|%2F|[\\/])\S*/gi, "[caminho no PC]")
    .replace(/(?<![:/\w])\/\/[\w.$-]+\/\S+/g, "[caminho no PC]")
    // Linha de .env: o nome fica, o valor não.
    .replace(/^(\s*(?:export\s+)?[A-Z][A-Z0-9_]{2,}\s*=\s*)\S.*$/gm, "$1***")
    // Palavra comprida que mistura maiúscula, minúscula e número, ou só hexadecimal: tem cara de chave.
    .replace(/(?<![\w-])(?=[\w-]*[a-z])(?=[\w-]*[A-Z])(?=[\w-]*\d)[\w-]{32,}/g, "***")
    .replace(/\b[a-f0-9]{48,}\b/gi, "***");
  return semUsuario(semCodigoSolto(texto));
}
