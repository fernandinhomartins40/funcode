// Primeiro uso: o que o aluno já passou e onde moram os projetos dele. Fica em config/aluno.json, gravado a cada passo,
// para fechar o app no meio não perder nada.
import { existsSync, mkdirSync, rmSync, statSync, statfsSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, parse, resolve, sep } from "node:path";
import { DADOS, expandirCaminho, gravarAtomico, lerJsonDeDados } from "./config.js";
import type { AlunoSalvo, AvaliacaoPasta } from "./tipos.js";

const ARQUIVO = () => join(DADOS, "config", "aluno.json");
export const PASSOS = 5;

export function lerAluno(): AlunoSalvo {
  const a = lerJsonDeDados(ARQUIVO());
  return a && typeof a === "object" && !Array.isArray(a) ? (a as AlunoSalvo) : {};
}

const texto = (v: unknown, max: number) => (typeof v === "string" && v.trim() && v.trim().length <= max && !/[\x00-\x1f]/.test(v) ? v.trim() : undefined);

/** Só os campos conhecidos, e só com valor que serve. A pasta tem rota própria, com avaliação. */
export function salvarAluno(m: Partial<Record<keyof AlunoSalvo, unknown>>): AlunoSalvo {
  const a = lerAluno();
  if (Number.isInteger(m.passo) && (m.passo as number) >= 0 && (m.passo as number) < PASSOS) a.passo = m.passo as number;
  if (typeof m.concluidas === "boolean") a.concluidas = m.concluidas;
  if (typeof m.gitAdiado === "boolean") a.gitAdiado = m.gitAdiado;
  const nome = texto(m.nome, 80);
  const email = texto(m.email, 120);
  if (nome) a.nome = nome;
  if (email && /^[^\s@]+@[^\s@]+$/.test(email)) a.email = email;
  if (texto(m.pasta, 240)) a.pasta = texto(m.pasta, 240);
  if (Array.isArray(m.criadas)) a.criadas = m.criadas.filter((x): x is string => typeof x === "string").slice(-200);
  gravarAtomico(ARQUIVO(), JSON.stringify(a, null, 2) + "\n");
  return a;
}

export const pastaSugerida = (env: NodeJS.ProcessEnv = process.env) => join(env.USERPROFILE || homedir(), "ProjetosCodey");

const mesma = (a: string) => resolve(a).toLowerCase();
/** Guarda que o Codey criou esta pasta: só essas viram repositório sozinhas. */
export function anotarCriada(pasta: string): void {
  salvarAluno({ criadas: [...(lerAluno().criadas ?? []).filter((p) => mesma(p) !== mesma(pasta)), resolve(pasta)] });
}
export const foiCriada = (pasta: string) => (lerAluno().criadas ?? []).some((p) => mesma(p) === mesma(pasta));

function sincronizada(caminho: string, env: NodeJS.ProcessEnv): boolean {
  const raizes = [env.OneDrive, env.OneDriveConsumer, env.OneDriveCommercial].filter((r): r is string => !!r).map(mesma);
  const c = mesma(caminho);
  return raizes.some((r) => c === r || c.startsWith(r + sep)) || c.split(sep).some((parte) => /^onedrive($| - )/.test(parte));
}

const POUCO_GB = 5;
const MINIMO_GB = 0.5;

/** Diz se a pasta serve, sem apagar nem mover nada. criar: cria a pasta antes de testar a escrita. */
export function avaliarPasta(pedido: unknown, criar = false, env: NodeJS.ProcessEnv = process.env, disco: typeof statfsSync = statfsSync): AvaliacaoPasta {
  const bruto = typeof pedido === "string" ? expandirCaminho(pedido.trim()) : "";
  const nao = (erro: string, caminho = bruto): AvaliacaoPasta => ({ caminho, existe: false, ok: false, erro, avisos: [] });
  if (!bruto || !isAbsolute(bruto) || !/^[a-z]:[\\/]|^\//i.test(bruto)) return nao("Escreva o caminho completo, como C:\\Users\\voce\\ProjetosCodey.");
  const caminho = resolve(bruto);
  if (caminho === parse(caminho).root) return nao("Escolha uma pasta dentro do disco, não o disco inteiro.", caminho);
  // A primeira pasta que já existe no caminho: nela se mede o espaço.
  let base = caminho;
  while (!existsSync(base) && dirname(base) !== base) base = dirname(base);
  if (!existsSync(base)) return nao("Este disco não existe.", caminho);
  if (!statSync(base).isDirectory()) return nao("Já existe um arquivo com esse nome. Escolha outro.", caminho);
  const avisos: string[] = [];
  let livreGB: number | undefined;
  try {
    const s = disco(base);
    livreGB = Math.round((Number(s.bavail) * Number(s.bsize)) / 1024 ** 3 * 10) / 10;
  } catch {
    // sem a informação: segue sem avisar
  }
  if (livreGB !== undefined && livreGB < MINIMO_GB) return { ...nao("O disco está quase cheio. Libere espaço ou escolha outro disco.", caminho), livreGB };
  if (livreGB !== undefined && livreGB < POUCO_GB) avisos.push(`O disco tem só ${livreGB.toLocaleString("pt-BR")} GB livres. Projetos com muitas peças podem não caber.`);
  if (sincronizada(caminho, env)) avisos.push("Esta pasta é sincronizada pelo OneDrive. Ele pode travar arquivos no meio do trabalho e enviar milhares de arquivos para a nuvem. Prefira uma pasta fora dele.");
  try {
    if (criar) mkdirSync(caminho, { recursive: true });
    const onde = existsSync(caminho) ? caminho : base;
    const prova = join(onde, `.codey-teste-${process.pid}-${Date.now()}`);
    writeFileSync(prova, "", { flag: "wx" });
    rmSync(prova, { force: true });
  } catch {
    return { ...nao("O Windows não deixa gravar nesta pasta. Escolha uma dentro da sua pasta de usuário.", caminho), livreGB };
  }
  return { caminho, existe: existsSync(caminho), ok: true, avisos, ...(livreGB !== undefined && { livreGB }) };
}
