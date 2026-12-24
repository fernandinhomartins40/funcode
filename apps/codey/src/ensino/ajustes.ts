// Lê e muda o ajustes.js SEM executar nada: o analisador (acorn) só monta a árvore do código. Sem eval, import ou vm.
// Só valor escrito direto vira controle (texto, número ou verdadeiro/falso). Gravar troca só os caracteres do valor: o
// resto do arquivo (comentários, ordem, quebras de linha e o que o aluno escreveu) fica como estava.
import { parse, type Node } from "acorn";
import type { Controle } from "./tipos.js";

export type Valor = string | number | boolean;
export interface Constante {
  linha: number;
  inicio: number;
  fim: number;
  /** Ausente quando não é um valor escrito direto (uma conta, outra constante, uma lista). */
  valor?: Valor;
}
export type Leitura = { ok: true; constantes: Map<string, Constante> } | { ok: false; linha: number };

export const MAXIMO_AJUSTES = 200 * 1024;

type No = Node & Record<string, any>;

function valorDe(n: No | null | undefined): Valor | undefined {
  if (!n) return undefined;
  if (n.type === "Literal") return ["string", "boolean"].includes(typeof n.value) || Number.isFinite(n.value) ? (n.value as Valor) : undefined;
  if (n.type === "UnaryExpression" && n.operator === "-" && n.argument.type === "Literal" && Number.isFinite(n.argument.value)) return -n.argument.value;
  if (n.type === "TemplateLiteral" && n.expressions.length === 0) return n.quasis[0].value.cooked ?? undefined;
  return undefined;
}

export function lerConstantes(codigo: string): Leitura {
  const analisar = (sourceType: "script" | "module") => parse(codigo, { ecmaVersion: "latest", sourceType, locations: true }) as unknown as No;
  let arvore: No;
  try {
    arvore = analisar("script");
  } catch (primeiro) {
    try {
      arvore = analisar("module"); // "export const" só existe em módulo
    } catch (segundo) {
      const e = (/^\s*(export|import)\b/m.test(codigo) ? segundo : primeiro) as { loc?: { line: number } };
      return { ok: false, linha: e.loc?.line ?? 1 };
    }
  }
  const constantes = new Map<string, Constante>();
  for (const no of arvore.body as No[]) {
    const d: No = no.type === "ExportNamedDeclaration" ? no.declaration : no;
    if (d?.type !== "VariableDeclaration") continue;
    for (const v of d.declarations as No[]) {
      if (v.id.type !== "Identifier") continue;
      const init = v.init as No | null;
      const alvo = init ?? v;
      constantes.set(v.id.name, { linha: alvo.loc!.start.line, inicio: alvo.start, fim: alvo.end, valor: valorDe(init) });
    }
  }
  return { ok: true, constantes };
}

export class ErroAjuste extends Error {}

/** O texto que entra no código, conferido pelo controle. Nada que venha da tela vira código além de um valor simples. */
export function literal(c: Controle, valor: unknown): string {
  if (c.tipo === "numero") {
    if (typeof valor !== "number" || !Number.isFinite(valor) || valor < c.minimo || valor > c.maximo) throw new ErroAjuste(`${c.rotulo} vai de ${c.minimo} a ${c.maximo}.`);
    return String(valor === 0 ? 0 : valor);
  }
  if (c.tipo === "liga-desliga") {
    if (typeof valor !== "boolean") throw new ErroAjuste(`${c.rotulo} só aceita ligado ou desligado.`);
    return String(valor);
  }
  if (typeof valor !== "string") throw new ErroAjuste(`${c.rotulo} precisa ser um texto.`);
  if (c.tipo === "cor" && !/^#[0-9a-f]{6}$/i.test(valor)) throw new ErroAjuste(`${c.rotulo} precisa ser uma cor como #c9fa45.`);
  if (c.tipo === "escolha" && !c.opcoes.includes(valor)) throw new ErroAjuste(`${c.rotulo} só aceita: ${c.opcoes.join(", ")}.`);
  if (c.tipo === "texto" && valor.length > c.tamanhoMaximo) throw new ErroAjuste(`${c.rotulo} aceita até ${c.tamanhoMaximo} letras.`);
  return JSON.stringify(c.tipo === "cor" ? valor.toLowerCase() : valor);
}

/** Por que este valor não serve para este controle, em palavras simples. Sem resposta: está tudo certo. */
export function problemaDoValor(c: Controle, valor: Valor): string | undefined {
  const tipo = c.tipo === "numero" ? "number" : c.tipo === "liga-desliga" ? "boolean" : "string";
  if (typeof valor !== tipo) return `No código está ${JSON.stringify(valor)}, e este controle espera ${tipo === "number" ? "um número" : tipo === "boolean" ? "true ou false" : "um texto entre aspas"}.`;
  try {
    literal(c, valor);
    return undefined;
  } catch (e) {
    return `No código está ${JSON.stringify(valor)}. ${(e as Error).message}`;
  }
}

/** Troca só o valor da constante. Lança se o arquivo tem erro ou se a constante sumiu ou virou conta. */
export function trocarValor(codigo: string, chave: string, novo: string): string {
  const l = lerConstantes(codigo);
  if (!l.ok) throw new ErroAjuste(`O ajustes.js tem um erro de escrita perto da linha ${l.linha}. Conserte antes de usar o controle.`);
  const c = l.constantes.get(chave);
  if (!c) throw new ErroAjuste(`Não achei ${chave} no ajustes.js. Pode ter sido apagado ou trocado de nome.`);
  if (c.valor === undefined) throw new ErroAjuste(`${chave} não é um valor escrito direto. Mude na linha ${c.linha}.`);
  return codigo.slice(0, c.inicio) + novo + codigo.slice(c.fim);
}
