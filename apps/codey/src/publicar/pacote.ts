// O que vai para a internet. O projeto é dado não confiável: vale a lista do que PODE ir (as mesmas regras da prévia), e
// tudo é lido para a memória uma vez só. A lista, a barreira de segredos e o envio usam esses mesmos bytes: arquivo que
// muda depois disso não muda o que foi conferido.
//
// Limite conhecido: o atributo "oculto" do Windows não é visto; oculto aqui é o nome que começa com ponto.
import { createHash } from "node:crypto";
import { open, readdir, readFile, realpath, stat } from "node:fs/promises";
import { join, posix } from "node:path";
import { arquivoReal, caminhoPermitido, COM_SEGREDO, decodificar, parteBoa } from "../ensino/arquivos.js";
import { nomeDeSegredo } from "../orquestra/segredos.js";
import { ErroVersao } from "../versoes/git-seguro.js";
import type { ArquivoQueFica, PastaPronta, ProblemaDoSite, Site } from "./tipos.js";

/** O máximo da Cloudflare por arquivo. Os outros limites são do Codey, bem abaixo dos dela. */
export const MAXIMO_POR_ARQUIVO = 25 * 1024 * 1024;
const MAXIMO_DE_ARQUIVOS = 5000;
const MAXIMO_NO_TOTAL = 200 * 1024 * 1024;
const MAXIMO_VISTO = 50_000;
const NIVEIS = 12;

export class SemSite extends ErroVersao {
  constructor(
    readonly tipo: ProblemaDoSite,
    texto: string,
    readonly prontas: PastaPronta[] = [],
  ) {
    super(422, texto);
  }
}
export interface ArquivoDoSite {
  caminho: string;
  bytes: Buffer;
}
export interface Pacote extends Site {
  conteudo: ArquivoDoSite[];
}

/** Coisas de quem faz o site, não de quem visita. Só vão se a página pedir por elas. */
const DE_TRABALHO = /^(painel\.json|package(-lock)?\.json|npm-shrinkwrap\.json|composer\.json|(ts|js)config.*\.json|.*\.config\.m?js|.*\.(test|spec)\.m?js|(server|servidor)\.m?js|_worker\.js|(readme|claude|agents|gemini|license|licenca|licença|changelog|contributing|todo|notas|anotacoes|anotações)(\..*)?)$/i;
const DE_TEXTO = /\.(html?|css|m?js|json|svg|webmanifest)$/i;
const PASTAS_FORA = new Set(["node_modules", "functions", "__pycache__", "venv"]);
/** Pasta onde os montadores mais usados deixam a página pronta. */
const PRONTAS = ["dist", "build", "out"];

// ---------- Que projeto é este ----------

const lerJson = async (arquivo: string): Promise<any> => {
  try {
    if ((await stat(arquivo)).size > 1024 * 1024) return undefined;
    return JSON.parse(decodificar(await readFile(arquivo))?.texto.replace(/^\ufeff/, "") ?? "");
  } catch {
    return undefined;
  }
};
const MONTADORES = ["vite", "next", "nuxt", "astro", "react-scripts", "@angular/core", "@sveltejs/kit", "svelte", "gatsby", "parcel", "webpack", "@11ty/eleventy", "expo", "@remix-run/dev", "@vue/cli-service"];
const SERVIDORES = ["express", "fastify", "koa", "@nestjs/core", "@hapi/hapi", "hono", "socket.io", "ws"];
const ARQUIVOS_DE_SERVIDOR = /^(server\.(m|c)?[jt]s|servidor\.(m|c)?js|app\.py|main\.py|manage\.py|wsgi\.py|index\.php|composer\.json|gemfile|pom\.xml|go\.mod|_worker\.js|functions)$/i;

async function comPagina(pasta: string, opcoes: string[]): Promise<PastaPronta[]> {
  const achadas: PastaPronta[] = [];
  for (const p of opcoes) {
    const a = await arquivoReal(pasta, p ? `${p}/index.html` : "index.html");
    if (a) achadas.push({ pasta: p, quando: Math.round((await stat(a.caminho)).mtimeMs) });
  }
  return achadas;
}
/** Sem página para mostrar, ou com uma parte que precisa ser montada ou de um servidor: diz qual e o que dá para fazer. */
async function reconhecer(pasta: string): Promise<void> {
  const nomes = await readdir(pasta).catch(() => {
    throw new SemSite("erro", "Não consegui abrir a pasta do projeto. Confira se ela ainda existe.");
  });
  const pacote = nomes.some((n) => n.toLowerCase() === "package.json") ? await lerJson(join(pasta, "package.json")) : undefined;
  const depende = new Set(Object.keys({ ...pacote?.dependencies, ...pacote?.devDependencies }));
  const servidor = SERVIDORES.some((s) => s in (pacote?.dependencies ?? {})) || nomes.some((n) => ARQUIVOS_DE_SERVIDOR.test(n));
  if (typeof pacote?.scripts?.build === "string" || MONTADORES.some((m) => depende.has(m))) {
    const prontas = await comPagina(pasta, PRONTAS);
    const texto = prontas.length
      ? "O código dele vira uma página pronta antes de ir ao ar. Achei uma pasta com ela."
      : "O código dele precisa virar uma página pronta antes de ir ao ar, e isso ainda não acontece por aqui. Peça à IA para montar. Se surgir uma pasta dist, build ou out com index.html, volte aqui.";
    throw new SemSite("montagem", texto, prontas);
  }
  if (servidor) {
    const prontas = await comPagina(pasta, [...PRONTAS, "public", ""]);
    throw new SemSite("servidor", `Este projeto tem uma parte que roda em um servidor, e aqui só vai ao ar a página.${prontas.length ? " Dá para publicar só ela, mas o que depende do servidor não vai funcionar." : ""}`, prontas);
  }
  if (await arquivoReal(pasta, "index.html")) return;
  const prontas = await comPagina(pasta, PRONTAS);
  throw new SemSite("sem-pagina", prontas.length ? "Não há um index.html na pasta do projeto, mas achei uma pasta com a página pronta." : "Para ir ao ar, o projeto precisa de um arquivo index.html na pasta principal. Peça à IA para criar a página inicial com esse nome.", prontas);
}

// ---------- Achar e ler ----------

interface Achado {
  caminho: string;
  tamanho: number;
  marca: string;
}
async function percorrer(raiz: string): Promise<{ achados: Achado[]; fica: ArquivoQueFica[] }> {
  const achados: Achado[] = [];
  const fica: ArquivoQueFica[] = [];
  let vistos = 0;
  async function dentro(prefixo: string, nivel: number): Promise<void> {
    const itens = await readdir(join(raiz, prefixo), { withFileTypes: true }).catch(() => undefined);
    if (!itens) return void fica.push({ caminho: prefixo, motivo: "não consegui abrir" });
    for (const i of itens.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const caminho = prefixo ? `${prefixo}/${i.name}` : i.name;
      const nao = (motivo: string) => void fica.push({ caminho, motivo });
      if (++vistos > MAXIMO_VISTO) throw new SemSite("muitos-arquivos", "Esta pasta tem arquivos demais. Confira se ela é mesmo a pasta do site.");
      if (i.isSymbolicLink()) nao("atalho para outro lugar");
      else if (i.isDirectory()) {
        if (PASTAS_FORA.has(i.name.toLowerCase())) nao(i.name.toLowerCase() === "functions" ? "parte de servidor" : "ferramenta de quem faz o site");
        else if (i.name.startsWith(".")) nao("pasta oculta");
        else if (!parteBoa(i.name) || nivel >= NIVEIS) nao("pasta com nome ou lugar que o site não aceita");
        else await dentro(caminho, nivel + 1);
      } else if (nomeDeSegredo(caminho) || COM_SEGREDO.test(i.name)) nao("parece guardar senha ou chave");
      else if (i.name.startsWith(".")) nao("arquivo oculto");
      else if (!i.isFile() || !caminhoPermitido(caminho)) nao("tipo de arquivo que o site não usa");
      else {
        const s = await stat(join(raiz, ...caminho.split("/"))).catch(() => undefined);
        if (!s) nao("não consegui ler");
        else if (s.nlink > 1) nao("ligado a um arquivo de outro lugar");
        else achados.push({ caminho, tamanho: s.size, marca: `${s.size}:${s.mtimeMs}:${s.ino}` });
        if (achados.length > MAXIMO_DE_ARQUIVOS) throw new SemSite("muitos-arquivos", `O site passou de ${MAXIMO_DE_ARQUIVOS.toLocaleString("pt-BR")} arquivos. Apague o que não usa ou junte as imagens.`);
      }
    }
  }
  await dentro("", 0);
  return { achados, fica };
}
/** Lê pelo mesmo arquivo aberto que foi conferido: trocar por um atalho no meio do caminho não engana. */
async function lerArquivo(raiz: string, caminho: string): Promise<Buffer | undefined> {
  const real = await arquivoReal(raiz, caminho);
  if (!real) return undefined;
  const a = await open(real.caminho, "r").catch(() => undefined);
  if (!a) return undefined;
  try {
    const aberto = await a.stat({ bigint: true });
    const depois = await arquivoReal(raiz, caminho);
    const agora = depois && (await stat(depois.caminho, { bigint: true }));
    if (!aberto.isFile() || aberto.nlink > 1n || !agora || agora.ino !== aberto.ino || agora.dev !== aberto.dev) return undefined;
    if (aberto.size > BigInt(MAXIMO_POR_ARQUIVO)) return undefined;
    return await a.readFile();
  } catch {
    return undefined;
  } finally {
    await a.close();
  }
}

// ---------- Avisos ----------

const CITA = (nome: string) => new RegExp(`["'\`(=/]${nome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=["'\`)?#\\s>])`, "i");
/** src="...", href="..." e url(...): só o que é claramente um arquivo do próprio site. */
function pedidos(caminho: string, texto: string): string[] {
  const re = /\.css$/i.test(caminho) ? /url\(\s*["']?([^"')]+)["']?\s*\)/gi : /\s(?:src|href|poster)\s*=\s*["']([^"']+)["']/gi;
  const pasta = posix.dirname(`/${caminho}`);
  return [...texto.matchAll(re)].slice(0, 500).flatMap((m) => {
    const bruto = m[1]!.trim().split(/[?#]/)[0]!;
    if (!bruto || /^([a-z][a-z0-9+.-]*:|\/\/)|[${}<]/i.test(bruto)) return [];
    try {
      const alvo = posix.resolve(pasta, decodeURIComponent(bruto)).slice(1);
      return /\.[a-z0-9]{1,8}$/i.test(alvo) ? [alvo] : [];
    } catch {
      return [];
    }
  });
}
function avisar(textos: Map<string, string>, vai: Set<string>, fica: ArquivoQueFica[]): string[] {
  const porMinuscula = new Map([...vai].map((c) => [c.toLowerCase(), c]));
  const ficou = new Map(fica.map((f) => [f.caminho.toLowerCase(), f.motivo]));
  const avisos = new Set<string>();
  for (const [caminho, texto] of textos) {
    if (/\.(html?|css|m?js)$/i.test(caminho)) {
      if (/\bfile:\/\/\/|[^a-z]c:[\\/]+users[\\/]/i.test(texto)) avisos.add(`${caminho} usa um arquivo por um caminho deste computador. No celular ele não abre.`);
      if (/\bhttps?:\/\/(localhost|127\.0\.0\.1)\b/i.test(texto)) avisos.add(`${caminho} chama um endereço que só existe neste computador (localhost).`);
    }
    if (!/\.(html?|css)$/i.test(caminho)) continue;
    for (const alvo of pedidos(caminho, texto)) {
      if (vai.has(alvo)) continue;
      const parecido = porMinuscula.get(alvo.toLowerCase());
      if (parecido) avisos.add(`${caminho} pede ${alvo}, mas o arquivo se chama ${parecido}. Na internet, letra maiúscula faz diferença.`);
      else if (ficou.has(alvo.toLowerCase())) avisos.add(`${caminho} pede ${alvo}, que não vai: ${ficou.get(alvo.toLowerCase())}.`);
      else avisos.add(`${caminho} pede ${alvo}, que não existe no projeto.`);
    }
  }
  const comAcento = [...vai].find((c) => /[^\x21-\x7e]/.test(c));
  if (comAcento) avisos.add(`${comAcento} tem acento ou espaço no nome, e alguns celulares podem não abrir. Prefira nomes simples.`);
  return [...avisos].slice(0, 6);
}

// ---------- Montar ----------

/** Lê o site inteiro. `pasta`: a escolhida pelo aluno entre as prontas, ou nada para o projeto comum. */
export async function montarPacote(projeto: string, pasta?: string): Promise<Pacote> {
  let raiz = projeto;
  if (pasta === undefined) await reconhecer(projeto);
  else {
    const prontas = await reconhecer(projeto).then(() => [] as PastaPronta[], (e) => (e instanceof SemSite ? e.prontas : Promise.reject(e)));
    if (!prontas.some((p) => p.pasta === pasta)) throw new SemSite("sem-pagina", "A pasta escolhida não tem mais uma página pronta. Atualize a tela.");
    raiz = pasta ? join(await realpath(projeto), pasta) : projeto;
  }
  const { achados, fica } = await percorrer(raiz);
  if (!achados.some((a) => a.caminho === "index.html")) throw new SemSite("sem-pagina", "O arquivo principal precisa se chamar index.html, com letras minúsculas.");
  const grande = achados.find((a) => a.tamanho > MAXIMO_POR_ARQUIVO);
  if (grande) throw new SemSite("arquivo-grande", `${grande.caminho} tem ${Math.ceil(grande.tamanho / 1024 / 1024)} MB. Cada arquivo pode ter até 25 MB. Peça à IA para diminuir, ou use um vídeo do YouTube no lugar.`);
  if (achados.reduce((n, a) => n + a.tamanho, 0) > MAXIMO_NO_TOTAL) throw new SemSite("arquivo-grande", "O site passou de 200 MB. Diminua as imagens e os vídeos e tente de novo.");

  const lidos: ArquivoDoSite[] = [];
  let bytes = 0;
  for (const a of achados) {
    const b = await lerArquivo(raiz, a.caminho);
    if (!b) throw new SemSite("erro", `Não consegui ler ${a.caminho}. Ele pode estar aberto em outro programa. Feche e tente de novo.`);
    if ((bytes += b.length) > MAXIMO_NO_TOTAL || b.length > MAXIMO_POR_ARQUIVO) throw new SemSite("arquivo-grande", "Os arquivos cresceram enquanto eu lia. Tente de novo.");
    lidos.push({ caminho: a.caminho, bytes: b });
  }
  const textoDe = (x: ArquivoDoSite) => (DE_TEXTO.test(x.caminho) && x.bytes.length <= 2 * 1024 * 1024 ? (decodificar(x.bytes)?.texto ?? "") : "");
  const nomeDe = (c: string) => c.split("/").at(-1)!;
  const doSite = lidos.filter((x) => !DE_TRABALHO.test(nomeDe(x.caminho)));
  const textos = new Map(doSite.map((x) => [x.caminho, textoDe(x)]).filter(([, t]) => t) as [string, string][]);
  const conteudo = lidos.filter((x) => {
    const nome = nomeDe(x.caminho);
    if (!DE_TRABALHO.test(nome) || (!/^_worker\.js$/i.test(nome) && [...textos.values()].some((t) => CITA(nome).test(t)))) return true;
    fica.push({ caminho: x.caminho, motivo: "arquivo de trabalho, a página não usa" });
    return false;
  });

  const h = createHash("sha256").update(`${pasta ?? "."}\n`);
  for (const x of conteudo) h.update(`${x.caminho}\0${createHash("sha256").update(x.bytes).digest("hex")}\n`);
  return {
    marca: h.digest("hex"),
    ...(pasta !== undefined && { pasta }),
    conteudo,
    arquivos: conteudo.slice(0, 300).map((x) => ({ caminho: x.caminho, tamanho: x.bytes.length })),
    total: conteudo.length,
    bytes: conteudo.reduce((n, x) => n + x.bytes.length, 0),
    fica: fica.slice(0, 100),
    avisos: avisar(textos, new Set(conteudo.map((x) => x.caminho)), fica),
  };
}

/** Muda quando algo na pasta muda, sem ler os arquivos: serve para não reler o site a cada olhada da tela. */
export async function assinatura(projeto: string): Promise<string> {
  const h = createHash("sha1");
  const { achados, fica } = await percorrer(projeto);
  for (const a of achados) h.update(`${a.caminho}\0${a.marca}\n`);
  for (const f of fica) h.update(`${f.caminho}\0${f.motivo}\n`);
  return h.digest("hex");
}
