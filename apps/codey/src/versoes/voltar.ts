// Trocar os arquivos do projeto pelos de uma versão, sem perder nada. Os de agora são movidos para uma pasta dentro do
// .git, os da versão entram no lugar, e só então a versão nova passa a valer. Se algo falha, ou o app fecha no meio, tudo
// volta para onde estava: nenhum passo daqui apaga arquivo do aluno.
import { existsSync, lstatSync, mkdirSync, readdirSync, realpathSync, renameSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { comparar, fotografar, type Fotografia } from "./fotografia.js";
import { ErroVersao, lerSePuder, partesNulas, texto, type Repo } from "./git-seguro.js";

interface Plano {
  tirar: string[]; // na ordem: o arquivo i fica em antes/i
  por: string[];
  ramo: string;
  /** O ramo antes da troca. Se ele andou, a troca terminou. */
  antes?: string;
}
const MARCA = "codey-volta-";
const DISPOSITIVO = /^(con|prn|aux|nul|(com|lpt)[0-9¹²³]) *(\.|$)/i;
/** Uma versão pode ter vindo de outra pessoa, com nome de arquivo que escaparia da pasta ou entraria no .git. */
const caminhoBom = (c: string) =>
  c.length <= 1000 && c.split("/").every((p) => !!p && p !== "." && p !== ".." && !/^(\.git|git~\d+)$/i.test(p) && !/[\\:*?"<>|\u0000-\u001f]/.test(p) && !/[. ]$/.test(p) && !DISPOSITIVO.test(p));
const chave = (c: string) => (process.platform === "win32" ? c.toLowerCase() : c);
const info = (c: string) => lstatSync(c, { throwIfNoEntry: false });

/** A pasta onde o arquivo mora existe de verdade dentro do projeto, sem atalho no caminho. */
function pastaCerta(raiz: string, caminho: string): void {
  let d = dirname(caminho);
  while (d !== "." && !existsSync(join(raiz, d))) d = dirname(d);
  if (d === ".") return;
  const dentro = relative(raiz, realpathSync.native(join(raiz, d)));
  if (isAbsolute(dentro) || chave(dentro.split(sep).join("/")) !== chave(d)) throw new ErroVersao(409, `A pasta ${d} é um atalho para outro lugar. Tire o atalho e tente de novo. Nada mudou.`);
}
/** Apaga só pasta vazia, subindo até o projeto. */
function limparVazias(raiz: string, caminhos: string[]): void {
  for (const c of caminhos)
    for (let d = dirname(c); d !== "."; d = dirname(d)) {
      try {
        rmdirSync(join(raiz, d));
      } catch {
        break;
      }
    }
}

/** Desfaz pelo que está no disco, então serve também depois de o app fechar no meio. Repetir não faz mal. */
function desfazer(raiz: string, dir: string, p: Plano): void {
  for (const c of p.por) {
    const novo = join(dir, "novo", c);
    if (existsSync(novo) || !info(join(raiz, c))) continue;
    mkdirSync(dirname(novo), { recursive: true });
    renameSync(join(raiz, c), novo);
  }
  limparVazias(raiz, p.por);
  for (const [i, c] of p.tirar.entries()) {
    const guardado = join(dir, "antes", String(i));
    if (!info(guardado)) continue;
    mkdirSync(dirname(join(raiz, c)), { recursive: true });
    renameSync(guardado, join(raiz, c));
  }
}
const descartar = (dir: string) => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

/** O app fechou no meio de uma troca: termina de desfazer (ou de limpar, se ela já valia). */
export async function recuperar(r: Repo): Promise<void> {
  if (!r.git) return;
  for (const nome of readdirSync(r.git).filter((n) => n.startsWith(MARCA))) {
    const dir = join(r.git, nome);
    const bruto = lerSePuder(join(dir, "plano.json"));
    if (bruto && !existsSync(join(dir, "pronto"))) {
      const p = JSON.parse(bruto) as Plano;
      if (![...p.tirar, ...p.por].every(caminhoBom)) throw new ErroVersao(500, "Uma volta ficou pela metade e não consegui desfazer. Peça ajuda antes de continuar.");
      const agora = texto((await r.dele(["rev-parse", "-q", "--verify", "--end-of-options", `refs/heads/${p.ramo}^{commit}`])).saida);
      if (agora === (p.antes ?? "")) desfazer(r.raiz, dir, p);
      else if (agora) await r.dele(["read-tree", agora]);
    }
    descartar(dir);
  }
}

export interface Troca {
  foto: Fotografia;
  /** A árvore que a pasta passa a ter. */
  alvo: string;
}

/**
 * A árvore que a pasta terá: a da versão, menos o que hoje existe fora das versões (ignorado, como o .env, ou de segredo),
 * que não é tocado; e com o .gitignore de hoje, para a volta não liberar um arquivo que ele protege.
 */
export async function arvoreDaVolta(r: Repo, foto: Fotografia, arvore: string, manterIgnorar: boolean): Promise<string> {
  const env = { GIT_INDEX_FILE: join(r.temporaria, "indice-alvo") };
  await r.limpo(["read-tree", arvore], { env });
  const listar = async (qual: string) => partesNulas(await r.limpo(["ls-tree", "-r", "-z", "--name-only", qual]));
  const [daVersao, deHoje] = [await listar(arvore), new Set((await listar(foto.arvore)).map(chave))];
  if (!daVersao.every(caminhoBom)) throw new ErroVersao(409, "Esta versão tem um arquivo com nome que o Windows não aceita. Não dá para voltar para ela por aqui.");
  const deFora = daVersao.filter((c) => {
    const i = deHoje.has(chave(c)) ? undefined : info(join(r.raiz, c));
    return i && !i.isDirectory();
  });
  const tirar = [...deFora, ...(manterIgnorar ? daVersao.filter((c) => chave(c) === ".gitignore") : [])];
  if (tirar.length) await r.limpo(["update-index", "--force-remove", "-z", "--stdin"], { env, entrada: `${tirar.join("\0")}\0` });
  if (manterIgnorar) {
    const [, modo, sha] = /^(\d+) blob ([0-9a-f]+)\t/.exec(texto(await r.limpo(["ls-tree", foto.arvore, "--", ".gitignore"]))) ?? [];
    if (sha) await r.limpo(["update-index", "--add", "--cacheinfo", `${modo},${sha},.gitignore`], { env });
  }
  return texto(await r.limpo(["write-tree"], { env }));
}

/** `valer` grava a versão e move o ramo, já com os arquivos no lugar. Se lançar, os arquivos voltam. */
export async function trocarArquivos(r: Repo, { foto, alvo }: Troca, onde: { ramo: string; commit?: string }, valer: () => Promise<void>, aoMover: (n: number) => void = () => {}): Promise<number> {
  const itens = await comparar(r, foto.arvore, alvo);
  if (itens.some((i) => i.modo === "160000")) throw new ErroVersao(409, "Esta versão aponta para outro repositório dentro do projeto. Não dá para voltar para ela por aqui.");
  // O .gitignore que só existe na fotografia (o Codey ainda não o escreveu) não está no disco para ser tirado.
  const tirar = itens.filter((i) => i.como !== "novo" && !(foto.criaIgnorar && i.caminho === ".gitignore")).map((i) => i.caminho);
  const por = itens.filter((i) => i.como !== "apagado").map((i) => i.caminho);
  if (![...tirar, ...por].every(caminhoBom)) throw new ErroVersao(409, "Há um arquivo com nome que não dá para trocar com segurança. Nada mudou.");
  const dir = join(r.git!, `${MARCA}${Date.now()}`);
  const medida = (c: string) => {
    const i = info(join(r.raiz, c));
    return i && `${i.mtimeMs}/${i.size}`;
  };
  let mexeu = false;
  const plano: Plano = { tirar, por, ramo: onde.ramo, ...(onde.commit && { antes: onde.commit }) };
  try {
    mkdirSync(join(dir, "antes"), { recursive: true });
    mkdirSync(join(dir, "novo"));
    if (por.length) {
      const env = { GIT_INDEX_FILE: join(r.temporaria, "indice-novo") };
      await r.limpo(["read-tree", alvo], { env });
      await r.limpo(["checkout-index", "-z", "--stdin", `--prefix=${join(dir, "novo").replaceAll("\\", "/")}/`], { env, entrada: `${por.join("\0")}\0` });
      if (!por.every((c) => info(join(dir, "novo", c)))) throw new ErroVersao(500, "Não consegui abrir todos os arquivos da versão. Nada mudou.");
    }
    // Alguém pode ter mexido depois da fotografia: ela é tirada de novo, e cada arquivo é conferido ao ser movido.
    const medidas = tirar.map(medida);
    if ((await fotografar(r, onde.commit)).arvore !== foto.arvore) throw new ErroVersao(409, "Os arquivos mudaram enquanto eu preparava a volta. Nada mudou. Tente de novo.");
    for (const c of [...tirar, ...por]) pastaCerta(r.raiz, c);
    writeFileSync(join(dir, "plano.json"), JSON.stringify(plano), { flush: true });
    mexeu = true;
    let n = 0;
    for (const [i, c] of tirar.entries()) {
      if (medida(c) !== medidas[i]) throw new ErroVersao(409, `O arquivo ${c} mudou agora mesmo. Voltei tudo para como estava. Tente de novo.`);
      if (medidas[i]) renameSync(join(r.raiz, c), join(dir, "antes", String(i)));
      aoMover(++n);
    }
    limparVazias(r.raiz, tirar);
    for (const c of por) {
      if (info(join(r.raiz, c))) throw new ErroVersao(409, `Já existe algo no lugar de ${c}. Voltei tudo para como estava.`);
      mkdirSync(dirname(join(r.raiz, c)), { recursive: true });
      renameSync(join(dir, "novo", c), join(r.raiz, c));
      aoMover(++n);
    }
    await valer();
    try {
      writeFileSync(join(dir, "pronto"), "");
    } catch {
      // com versão nova, o ramo já diz que terminou
    }
  } catch (e) {
    if (mexeu) {
      try {
        desfazer(r.raiz, dir, plano);
      } catch {
        // A pasta e o plano ficam: a próxima abertura tenta de novo.
        throw new ErroVersao(500, "A volta parou no meio porque um arquivo está aberto em outro programa. Feche os programas que usam o projeto e abra o Histórico de novo: eu termino de desfazer.");
      }
    }
    try {
      descartar(dir);
    } catch {
      // a próxima abertura limpa
    }
    if (e instanceof ErroVersao) throw e;
    if (["EBUSY", "EPERM", "EACCES"].includes((e as NodeJS.ErrnoException).code ?? "")) throw new ErroVersao(409, "Um arquivo do projeto está aberto em outro programa. Voltei tudo para como estava. Feche o programa e tente de novo.");
    throw new ErroVersao(500, "Não consegui trocar os arquivos. O projeto continua como estava.");
  }
  try {
    descartar(dir);
  } catch {
    // já vale; a próxima abertura limpa
  }
  return tirar.length + por.filter((c) => !tirar.includes(c)).length;
}
