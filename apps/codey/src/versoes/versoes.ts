// As versões de um projeto: o que mudou, salvar, histórico e voltar. Tudo no PC, sem internet nem conta.
// Uma operação por vez em cada projeto, e nenhuma que mude algo enquanto a IA mexe nos arquivos.
import { portao } from "../orquestra/portao.js";
import { procurarSegredos } from "../orquestra/segredos.js";
import { ocultarSegredos } from "../sessoes.js";
import { lerRepositorio } from "../contratos/index.js";
import { pastaGrandeDemais } from "../ensino/previa.js";
import { cabecaDe, commitDe, comparar, conferirConteudo, escreverIgnorar, fotografar, gravarCommit, moverRamo, semTrava, trocarIndice, VAZIA, type Item } from "./fotografia.js";
import { comRepositorio, criarRepositorio, ErroVersao, partesNulas, SemRepositorio, texto, type Repo } from "./git-seguro.js";
import type { Achado, EstadoVersoes, Guardado, Mudanca, Resumo, TrechoMudado, Versao } from "./tipos.js";
import { arvoreDaVolta, recuperar, trocarArquivos } from "./voltar.js";

const MAXIMO_NA_LISTA = 200;
const MAXIMO_VERSOES = 200;
const GUARDADOS = "refs/codey/guardados";
const LIMITE_TESTES_MS = 5 * 60_000;
const ID = /^[0-9a-f]{40}$/;

export interface ProjetoComVersoes {
  id: string;
  nome: string;
  pasta: string;
}
export interface DepsVersoes {
  projeto(id: string): ProjetoComVersoes | undefined;
  /** A IA está mexendo nos arquivos deste projeto. */
  ocupado(id: string): boolean;
  proibidas?: string[];
  testar?: typeof portao;
  /** O Codey criou a pasta: os testes do projeto podem rodar sem o aluno marcar. */
  daCasa?(pasta: string): boolean;
  /** Depois de a pasta virar um repositório: nome e e-mail do aluno, se o Git dele não tem. */
  preparar?(pasta: string): Promise<void>;
  /** Só nos testes: chamado a cada arquivo trocado. */
  aoMover?(n: number): void;
}

/** O endereço guardado no Git do projeto, sem nunca devolver o texto dele: pode ter senha no meio. */
export function repositorioDe(config: Map<string, string>): EstadoVersoes["repositorio"] {
  const url = config.get("remote.origin.url");
  if (!url) return null;
  const limpa = url.replace(/^https:\/\/[^/@]*@github\.com\//i, "https://github.com/").replace(/^(?:ssh:\/\/)?git@github\.com[:/]/i, "https://github.com/");
  return lerRepositorio(limpa) ?? "outro-site";
}

const nomeCurto = (c: string) => c.split("/").at(-1)!;
/** Uma frase pronta para o aluno melhorar. */
export function sugerirFrase(m: Mudanca[]): string {
  if (!m.length) return "";
  const verbo = { novo: "Cria", mudado: "Muda", apagado: "Apaga" };
  const vistos = m.filter((x) => x.caminho !== ".gitignore");
  const lista = vistos.length ? vistos : m;
  const como = lista.every((x) => x.como === lista[0]!.como) ? verbo[lista[0]!.como] : "Muda";
  const nomes = lista.map((x) => nomeCurto(x.caminho));
  return ocultarSegredos(nomes.length > 2 ? `${como} ${nomes.length} arquivos` : `${como} ${nomes.join(" e ")}`).slice(0, 100);
}
const paraTela = (i: Item): Mudanca => ({ caminho: ocultarSegredos(i.caminho), como: i.como });

export function lerFrase(x: unknown): string {
  const f = typeof x === "string" ? x.replace(/[\s\p{C}]+/gu, " ").trim() : "";
  if (f.length < 3) throw new ErroVersao(400, "Escreva uma frase que diga o que mudou.");
  if (f.length > 200) throw new ErroVersao(400, "A frase passou de 200 letras. Conte só o principal.");
  return f;
}
export const barrado = (achados: Achado[], fazer: string) => new ErroVersao(422, achados.length === 1 ? `Achei um segredo no projeto. ${fazer}` : `Achei ${achados.length} segredos no projeto. ${fazer}`, { achados: achados.slice(0, 30) });

export function criarVersoes(d: DepsVersoes) {
  const testar = d.testar ?? portao;
  const filas = new Map<string, Promise<unknown>>();
  const mudando = new Set<string>();

  const projeto = (id: string): ProjetoComVersoes => {
    const p = d.projeto(id);
    if (!p) throw new ErroVersao(404, "Projeto não encontrado.");
    if (pastaGrandeDemais(p.pasta, d.proibidas)) throw new SemRepositorio("pasta-grande", "Esta pasta é grande demais para virar um projeto com versões. Use uma pasta só do projeto.");
    return p;
  };
  function naFila<T>(id: string, f: () => Promise<T>): Promise<T> {
    const vez = (filas.get(id) ?? Promise.resolve()).catch(() => undefined).then(f);
    const fim = vez.catch(() => undefined);
    filas.set(id, fim);
    void fim.then(() => filas.get(id) === fim && filas.delete(id));
    return vez;
  }
  /** Marca antes de conferir a IA, sem nada no meio: ela confere a marca antes de começar (`livre`). */
  async function mudar<T>(id: string, f: (p: ProjetoComVersoes) => Promise<T>): Promise<T> {
    const p = projeto(id);
    if (d.ocupado(id)) throw new ErroVersao(409, "A IA está mexendo no projeto. Espere ela terminar, ou clique em Parar, e tente de novo.");
    if (mudando.has(id)) throw new ErroVersao(409, "Ainda estou terminando o pedido anterior. Espere um instante.");
    mudando.add(id);
    try {
      return await naFila(id, () => f(p));
    } finally {
      mudando.delete(id);
    }
  }

  async function comecar(pasta: string): Promise<void> {
    await criarRepositorio(pasta);
    await d.preparar?.(pasta);
  }
  const fotoDe = async (r: Repo) => {
    const c = await cabecaDe(r);
    const foto = await fotografar(r, c.commit);
    const base = c.commit ? texto(await r.limpo(["rev-parse", `${c.commit}^{tree}`])) : VAZIA;
    return { c, foto, base, itens: await comparar(r, base, foto.arvore) };
  };
  /** O que o GitHub já tem, até onde este PC sabe. */
  const enviadoAte = async (r: Repo, ramo: string) => {
    const x = await commitDe(r, `refs/remotes/origin/${ramo}`);
    // O registro pode falar de algo que não está mais aqui.
    return x && (await r.limpoCru(["cat-file", "-e", `${x}^{commit}`])).codigo === 0 ? x : undefined;
  };
  const contar = async (r: Repo, ate: string | undefined, desde: string | undefined) =>
    ate ? Number(texto(await r.limpo(["rev-list", "--count", ate, ...(desde ? [`^${desde}`] : [])]))) : 0;

  async function listar(r: Repo, ate: string, desde?: string): Promise<Versao[]> {
    const dentro = new Set(texto(await r.limpo(["rev-list", ate, ...(desde ? [`^${desde}`] : [])])).split("\n"));
    const temEnvio = desde !== undefined;
    return partesNulas(await r.limpo(["rev-list", "--first-parent", `--max-count=${MAXIMO_VERSOES}`, "--no-commit-header", "--format=%H %ct %s%x00", ate]))
      .map((l) => /^([0-9a-f]{40}) (\d+) (.*)$/s.exec(l.trim()))
      .filter((m) => !!m)
      .map((m) => ({ id: m[1]!, quando: Number(m[2]) * 1000, frase: ocultarSegredos(m[3]!).slice(0, 200) || "(sem frase)", enviada: temEnvio && !dentro.has(m[1]!) }));
  }
  async function guardados(r: Repo): Promise<Guardado[]> {
    if (!r.git) return [];
    const v = await r.dele(["for-each-ref", "--sort=-refname", "--count=20", "--format=%(objectname) %(committerdate:unix) %(subject)", GUARDADOS]);
    return texto(v.saida).split("\n").flatMap((l) => {
      const m = /^([0-9a-f]{40}) (\d+) (.*)$/.exec(l);
      return m ? [{ id: m[1]!, quando: Number(m[2]) * 1000, frase: ocultarSegredos(m[3]!).slice(0, 200) }] : [];
    });
  }

  const nomeSugerido = (nome: string) => nome.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 60) || "meu-projeto";

  async function estado(id: string): Promise<EstadoVersoes> {
    const p = d.projeto(id);
    if (!p) throw new ErroVersao(404, "Projeto não encontrado.");
    const vazio: EstadoVersoes = { versoes: [], guardados: [], faltaEnviar: 0, repositorio: null, testes: [], testarAntes: false, nomeSugerido: nomeSugerido(p.nome) };
    try {
      projeto(id);
      const testes = (await testar.comandos(p.pasta)).filter((c) => c.modo === "rapido").map((c) => c.comando);
      const comTestes = { ...vazio, testes, testarAntes: testes.length > 0 && !!d.daCasa?.(p.pasta) };
      return await naFila(id, () =>
        comRepositorio(p.pasta, false, async (r) => {
          if (!d.ocupado(id)) await recuperar(r);
          const { c, foto, itens } = await fotoDe(r);
          const mudancas = itens.map(paraTela);
          const resumo: Resumo = { marca: foto.arvore, total: itens.length, mudancas: mudancas.slice(0, MAXIMO_NA_LISTA), sugestao: sugerirFrase(mudancas), soAqui: foto.soAqui.map(ocultarSegredos).slice(0, 20), outroGit: foto.outroGit.slice(0, 20) };
          const desde = await enviadoAte(r, c.ramo);
          return {
            ...comTestes,
            // Sem versão nenhuma e só com o .gitignore do Codey a pôr, não há o que salvar.
            resumo: !c.commit && itens.every((i) => i.caminho === ".gitignore") ? { ...resumo, total: 0, mudancas: [], sugestao: "" } : resumo,
            versoes: c.commit ? await listar(r, c.commit, desde) : [],
            guardados: await guardados(r),
            faltaEnviar: await contar(r, c.commit, desde),
            repositorio: repositorioDe(r.config),
          };
        }),
      );
    } catch (e) {
      if (e instanceof SemRepositorio) return { ...vazio, problema: { tipo: e.tipo, texto: e.message } };
      throw e;
    }
  }

  /** Salva o que o aluno viu no resumo (`marca`). Segredo no que mudou barra a versão antes de ela existir. */
  async function salvar(id: string, pedido: { frase: unknown; marca: unknown; testar?: unknown }): Promise<{ versao: string; portaoVerde: boolean }> {
    const frase = lerFrase(pedido.frase);
    return mudar(id, async (p) => {
      await comecar(p.pasta);
      const comandos = (await testar.comandos(p.pasta)).filter((c) => c.modo === "rapido");
      return comRepositorio(p.pasta, true, async (r) => {
        await recuperar(r);
        semTrava(r);
        const { c, foto, itens } = await fotoDe(r);
        if (foto.arvore !== pedido.marca) throw new ErroVersao(409, "Os arquivos mudaram depois que a lista apareceu. Confira a lista nova e salve de novo.", { mudou: true });
        if (!itens.length) throw new ErroVersao(409, "Nada mudou desde a última versão.");
        const achados = await conferirConteudo(r, itens);
        for (const a of await conferirFrase(frase)) achados.push(a);
        if (achados.length) throw barrado(achados, "A versão não foi salva.");
        if (comandos.length && pedido.testar === true) {
          const t = await testar.rodar(p.pasta, "rapido", LIMITE_TESTES_MS);
          const ruim = t.etapas.find((e) => !e.ok);
          if (ruim) throw new ErroVersao(422, "Os testes do projeto falharam. A versão não foi salva.", { teste: { nome: ruim.nome, erro: ocultarSegredos(ruim.erro ?? "").slice(0, 600) } });
        }
        const novo = await gravarCommit(r, foto.arvore, c.commit ? [c.commit] : [], frase);
        await moverRamo(r, c, novo, `commit: ${frase}`);
        if (foto.criaIgnorar) escreverIgnorar(r);
        await trocarIndice(r, novo);
        return { versao: novo, portaoVerde: !comandos.length || pedido.testar === true };
      });
    });
  }
  const conferirFrase = async (frase: string) => {
    return (await procurarSegredos("(frase da versão)", Buffer.from(frase))).map((a) => ({ ...a, linha: 0 }));
  };

  /** Guarda o que não está em nenhuma versão, num lugar que não vai para o GitHub. */
  async function guardar(r: Repo, c: { commit?: string }, foto: { arvore: string }, base: string, motivo: string): Promise<boolean> {
    // O que já estava separado para a próxima versão ("git add") pode ser diferente do que está na pasta.
    const separado = await r.dele(["write-tree"]);
    const outra = separado.codigo === 0 ? texto(separado.saida) : base;
    const pais = c.commit ? [c.commit] : [];
    if (outra !== base && outra !== foto.arvore) pais.push(await gravarCommit(r, outra, pais, "O que estava separado para a próxima versão"));
    else if (foto.arvore === base) return false;
    const commit = await gravarCommit(r, foto.arvore, pais, motivo);
    const v = await r.dele(["update-ref", `${GUARDADOS}/${Date.now()}`, commit, "0".repeat(40)]);
    if (v.codigo !== 0) throw new ErroVersao(500, "Não consegui guardar o que está sem salvar. Por isso não voltei nada.");
    return true;
  }

  const exigirId = (x: unknown): string => {
    if (typeof x !== "string" || !ID.test(x)) throw new ErroVersao(400, "Versão desconhecida.");
    return x;
  };

  /** Volta o projeto para uma versão. O histórico só cresce: entra uma versão nova com o conteúdo antigo. */
  async function voltar(id: string, pedida: unknown): Promise<{ guardou: boolean; criou: boolean; arquivos: number }> {
    const alvoId = exigirId(pedida);
    return mudar(id, (p) =>
      comRepositorio(p.pasta, true, async (r) => {
        await recuperar(r);
        semTrava(r);
        const { c, foto, base, itens } = await fotoDe(r);
        if (!c.commit || (await r.limpoCru(["merge-base", "--is-ancestor", alvoId, c.commit])).codigo !== 0) throw new ErroVersao(404, "Esta versão não está mais no histórico. Atualize a tela.");
        const alvo = await arvoreDaVolta(r, foto, `${alvoId}^{tree}`, true);
        if (alvo === foto.arvore) throw new ErroVersao(409, "O projeto já está igual a esta versão.");
        const achados = await conferirConteudo(r, await comparar(r, base, alvo));
        if (achados.length) throw barrado(achados, "Ele está na versão antiga, e voltar traria o segredo de novo. Nada mudou.");
        const frase = `Volta para: ${texto(await r.limpo(["rev-list", "--max-count=1", "--no-commit-header", "--format=%s", alvoId]))}`.slice(0, 200);
        const guardou = await guardar(r, c, foto, base, `Antes de voltar para: ${frase.slice(12)}`);
        // Igual à última versão (só desfez o que não estava salvo): não há versão nova a criar.
        const criou = (await comparar(r, base, alvo)).some((i) => !(i.caminho === ".gitignore" && !itens.length));
        let novo: string | undefined;
        const arquivos = await trocarArquivos(r, { foto, alvo }, c, async () => {
          if (!criou) return;
          novo = await gravarCommit(r, alvo, [c.commit!], frase);
          await moverRamo(r, c, novo, "commit: volta");
        }, d.aoMover);
        if (foto.criaIgnorar) escreverIgnorar(r);
        await trocarIndice(r, novo ?? c.commit);
        return { guardou, criou, arquivos };
      }),
    );
  }

  /** Traz de volta o que foi guardado, como mudanças ainda não salvas. O que estava sem salvar agora é guardado antes. */
  async function trazer(id: string, pedido: unknown): Promise<{ guardou: boolean; arquivos: number }> {
    const alvoId = exigirId(pedido);
    return mudar(id, (p) =>
      comRepositorio(p.pasta, true, async (r) => {
        await recuperar(r);
        semTrava(r);
        if (!(await guardados(r)).some((g) => g.id === alvoId)) throw new ErroVersao(404, "Não achei este guardado. Atualize a tela.");
        const { c, foto, base } = await fotoDe(r);
        const alvo = await arvoreDaVolta(r, foto, `${alvoId}^{tree}`, false);
        if (alvo === foto.arvore) throw new ErroVersao(409, "O projeto já está igual a este guardado.");
        const guardou = await guardar(r, c, foto, base, "Antes de trazer um guardado");
        const arquivos = await trocarArquivos(r, { foto, alvo }, c, async () => {}, d.aoMover);
        return { guardou, arquivos };
      }),
    );
  }

  /** O que mudou em uma versão (ou em um guardado), arquivo por arquivo. */
  async function mudancasDe(id: string, pedida: unknown): Promise<{ arquivos: TrechoMudado[]; total: number }> {
    const v = exigirId(pedida);
    const p = projeto(id);
    return naFila(id, () =>
      comRepositorio(p.pasta, false, async (r) => {
        const c = await cabecaDe(r);
        const conhecida = (c.commit && (await r.limpoCru(["merge-base", "--is-ancestor", v, c.commit])).codigo === 0) || (await guardados(r)).some((g) => g.id === v);
        if (!conhecida) throw new ErroVersao(404, "Esta versão não está mais no histórico. Atualize a tela.");
        const temPai = (await r.limpoCru(["rev-parse", "-q", "--verify", `${v}^1`])).codigo === 0;
        const antes = temPai ? `${v}^1` : VAZIA;
        const itens = await comparar(r, antes, v);
        const arquivos: TrechoMudado[] = [];
        for (const i of itens.slice(0, 40)) {
          const lido = await r.limpoCru(["diff-tree", "-p", "--no-ext-diff", "--no-textconv", "--no-renames", "--no-commit-id", "--unified=2", antes, v, "--", i.caminho], { limiteMs: 20_000 });
          const linhas = lido.codigo === 0 ? ocultarSegredos(lido.saida.subarray(0, 60_000).toString("utf8")).split("\n") : [];
          const comeco = linhas.findIndex((l) => l.startsWith("@@"));
          const uteis = comeco < 0 ? [] : linhas.slice(comeco).filter((l) => /^[-+ @]/.test(l)).map((l) => (l.startsWith("@@") ? "@" : l.slice(0, 300)));
          arquivos.push({ ...paraTela(i), linhas: uteis.slice(0, 160), cortado: uteis.length > 160 || lido.saida.length > 60_000 });
        }
        return { arquivos, total: itens.length };
      }),
    );
  }

  return {
    estado,
    salvar,
    voltar,
    trazer,
    mudancasDe,
    projeto,
    mudar,
    comecar,
    /** Espera a operação em andamento: a IA só começa a mexer depois dela. */
    async livre(id: string): Promise<void> {
      while (mudando.has(id)) await (filas.get(id) ?? new Promise((r) => setImmediate(r)));
    },
    /** Uma volta que o app fechado deixou pela metade é desfeita antes de alguém mexer no projeto. */
    async arrumar(id: string): Promise<void> {
      const p = d.projeto(id);
      if (!p || pastaGrandeDemais(p.pasta, d.proibidas)) return;
      await naFila(id, () => comRepositorio(p.pasta, false, recuperar)).catch((e: Error) => e instanceof SemRepositorio || console.error(`[versões] ${e.message}`));
    },
  };
}
export type Versoes = ReturnType<typeof criarVersoes>;
