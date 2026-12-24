// Publicar um projeto no Cloudflare Pages, na conta do aluno, pelo envio direto que a Cloudflare documenta (sem Wrangler):
//   projeto -> passe de envio -> o que falta enviar -> arquivos em lotes -> publicação -> o endereço responde.
// Fonte: https://developers.cloudflare.com/pages/get-started/direct-upload/
//
// Regras:
//  - vai exatamente o que foi lido e conferido (pacote.ts), e a IA não mexe no projeto enquanto ele é lido;
//  - endereço que já existe na conta e não nasceu deste projeto só é trocado se o aluno digitar o nome dele;
//  - repetir é seguro: os arquivos são achados pelo conteúdo, e o que já chegou não vai de novo;
//  - o texto que a Cloudflare responde nunca vai para a tela nem para o log.
import { blake3 } from "@noble/hashes/blake3.js";
import { createHash, randomBytes } from "node:crypto";
import { extname, resolve } from "node:path";
import { z } from "zod";
import { gravarAtomico, lerJsonDeDados } from "../config.js";
import { enderecoPublicado } from "../contratos/index.js";
import { TIPOS } from "../ensino/previa.js";
import { procurarSegredos } from "../orquestra/segredos.js";
import { criarPedir, type Pedir, type Resposta } from "../portal/http.js";
import { ErroVersao } from "../versoes/git-seguro.js";
import type { Achado } from "../versoes/tipos.js";
import { barrado, type Versoes } from "../versoes/versoes.js";
import type { CloudflareApp } from "./cloudflare-app.js";
import { CABECALHOS, type Nuvem } from "./conta.js";
import { assinatura, montarPacote, SemSite, type ArquivoDoSite, type Pacote } from "./pacote.js";
import type { Andamento, EstadoPublicar, Falha, MotivoDaFalha, Publicado, Site } from "./tipos.js";

const LOTE_BYTES = 4 * 1024 * 1024;
const LOTE_ARQUIVOS = 200;
const TENTATIVAS = 3;

/** O que a Cloudflare aceita num nome de projeto, que também vira o endereço. */
export const nomeDeSite = z.string().regex(/^[a-z0-9](?:[a-z0-9-]{1,56}[a-z0-9])$/);
const texto = z.string().min(1).max(100);
const registro = z.object({
  conta: texto,
  nome: nomeDeSite,
  id: texto,
  endereco: enderecoPublicado,
  daqui: z.boolean(),
  ultima: z.object({ id: texto, marca: texto, pasta: z.string().max(20).optional(), quando: z.number(), confirmada: z.boolean() }).optional(),
});
type Registro = z.infer<typeof registro>;
/** `criando`: o nome que o Codey ia criar. Fica se ele parou sem saber se deu tempo. */
const anotacao = z.object({ atual: registro.optional(), criando: z.object({ conta: texto, nome: nomeDeSite }).optional() });
type Anotacao = z.infer<typeof anotacao>;

const FALHAS: Record<MotivoDaFalha, string> = {
  "sem-internet": "Perdi a conexão com a Cloudflare. Confira a internet e publique de novo. O que já foi enviado não se perde.",
  "sem-login": "A Cloudflare não aceita mais este acesso. Ele venceu ou foi cancelado. Entre de novo e publique.",
  "sem-permissao": "O seu token não deixa publicar. Saia, crie outro token com a permissão Cloudflare Pages, Editar, e entre de novo.",
  calma: "Foram pedidos demais para a Cloudflare em pouco tempo. Espere 5 minutos e publique de novo.",
  "fora-do-ar": "A Cloudflare está com problemas agora. Seu projeto está bem. Espere alguns minutos e publique de novo.",
  recusou: "A Cloudflare não aceitou esta publicação. A conta grátis tem limite de sites e de publicações por mês. Confira no painel da Cloudflare, ou tente de novo mais tarde.",
  "nome-existe": "Já existe um site com este nome na sua conta, e ele não foi criado por este projeto.",
  "nome-ocupado": "A Cloudflare não aceitou este nome. Escolha outro.",
  "ligado-ao-git": "Este nome é de um site ligado a um repositório do Git, que se publica sozinho. Escolha outro nome.",
  "outra-conta": "Este projeto foi publicado por outra conta da Cloudflare. Entre com ela ou publique em um endereço novo.",
  falhou: "Algo deu errado ao publicar. Tente de novo.",
};
class Parou extends Error {
  constructor(readonly falha: Falha) {
    super(falha.motivo);
  }
}
const parar = (motivo: MotivoDaFalha, nome?: string) => new Parou({ motivo, texto: FALHAS[motivo], ...(nome && { nome }) });

/** A conta de cada arquivo, como a Cloudflare calcula: muda se o conteúdo ou a extensão mudar. */
export const marcaDaCloudflare = (x: ArquivoDoSite) =>
  Buffer.from(blake3(Buffer.from(x.bytes.toString("base64") + extname(x.caminho).slice(1)))).toString("hex").slice(0, 32);

export interface DepsPublicar {
  app: CloudflareApp;
  nuvem: Nuvem;
  versoes: Pick<Versoes, "projeto" | "mudar">;
  arquivo: string; // data/publicacoes.json
  /** O endereço respondeu com esta publicação: uma vez para cada uma. */
  aoPublicar(projetoId: string, endereco: string): void;
  aoTirar(projetoId: string): void;
  registrar?: (t: string) => void;
  tempos?: { entre: number; prazo: number };
}

export function criarPublicar(d: DepsPublicar) {
  const registrar = d.registrar ?? ((t: string) => console.log(`[publicar] ${t}`));
  const tempos = d.tempos ?? { entre: 2000, prazo: 120_000 };
  const api = criarPedir(d.app.api, 60_000, { cabecalhos: CABECALHOS, maximo: 4 * 1024 * 1024 });
  const apiDeEnvio = criarPedir(d.app.api, 10 * 60_000, { cabecalhos: CABECALHOS });
  const salvos = z.record(z.string(), z.unknown()).safeParse(lerJsonDeDados(d.arquivo)).data ?? {};
  const registros = new Map(Object.entries(salvos).flatMap(([k, v]) => {
    const a = anotacao.safeParse(v);
    return a.success ? [[k, a.data] as const] : [];
  }));
  const trabalhos = new Map<string, Andamento>();
  const lidos = new Map<string, { chave: string; site?: Site; problema?: EstadoPublicar["problema"] }>();
  let encerrado = false;

  const chaveDa = (pasta: string) => resolve(pasta).toLowerCase();
  const atualDe = (pasta: string) => registros.get(chaveDa(pasta))?.atual;
  function anotar(pasta: string, a?: Anotacao): void {
    if (a) registros.set(chaveDa(pasta), a);
    else registros.delete(chaveDa(pasta));
    gravarAtomico(d.arquivo, JSON.stringify(Object.fromEntries(registros)));
  }
  const ehDe = (id: string, pasta: string) => {
    try {
      return projeto(id).pasta === pasta;
    } catch {
      return false;
    }
  };
  const rodando = (id: string) => {
    const t = trabalhos.get(id);
    return !!t && t.fase !== "pronto" && t.fase !== "falhou";
  };
  const nomeSugerido = (nome: string) => {
    const n = nome.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
    return n.length >= 3 ? n : "meu-projeto";
  };

  // ---------- O que a tela vê ----------

  const semConteudo = ({ conteudo: _, ...s }: Pacote): Site => s;
  async function olhar(pasta: string, escolhida?: string): Promise<{ site?: Site; problema?: EstadoPublicar["problema"] }> {
    try {
      const chave = `${escolhida ?? "?"}:${await assinatura(pasta)}`;
      const antes = lidos.get(chaveDa(pasta));
      if (antes?.chave === chave) return antes;
      const novo = await montarPacote(pasta, escolhida).then(
        (p) => ({ chave, site: semConteudo(p) }),
        (e) => {
          if (e instanceof SemSite) return { chave, problema: { tipo: e.tipo, texto: e.message, prontas: e.prontas } };
          throw e;
        },
      );
      if (novo && !("problema" in novo && novo.problema.tipo === "erro")) lidos.set(chaveDa(pasta), novo); // arquivo em uso: olha de novo na próxima
      return novo;
    } catch (e) {
      if (e instanceof SemSite) return { problema: { tipo: e.tipo, texto: e.message, prontas: e.prontas } };
      throw e;
    }
  }
  const publicadoDe = (r: Registro | undefined, site?: Site): Publicado | undefined =>
    r
      ? {
          nome: r.nome,
          endereco: r.endereco,
          ...(r.ultima && { quando: r.ultima.quando }),
          mudou: !!r.ultima && !!site && site.marca !== r.ultima.marca,
          esperando: !!r.ultima && !r.ultima.confirmada,
          daqui: r.daqui,
          outraConta: !!d.nuvem.contaAtual() && d.nuvem.contaAtual()!.id !== r.conta,
          painel: `https://dash.cloudflare.com/${encodeURIComponent(r.conta)}/pages/view/${r.nome}`,
        }
      : undefined;

  async function estado(id: string, escolhida?: unknown): Promise<EstadoPublicar> {
    const p = projeto(id);
    const r = atualDe(p.pasta);
    // Sem escolha nova, vale a pasta da última publicação.
    const pasta = typeof escolhida === "string" ? escolhida : r?.ultima?.pasta;
    let visto = await olhar(p.pasta, pasta);
    if (visto.problema && typeof escolhida !== "string" && pasta !== undefined) visto = await olhar(p.pasta);
    const publicado = publicadoDe(r, visto.site);
    const andamento = trabalhos.get(id);
    return { ...(visto.site && { site: visto.site }), ...(visto.problema && { problema: visto.problema }), ...(publicado && { publicado }), ...(andamento && { andamento: { ...andamento } }), nomeSugerido: r?.nome ?? nomeSugerido(p.nome) };
  }
  function projeto(id: string) {
    try {
      return d.versoes.projeto(id);
    } catch (e) {
      if (e instanceof ErroVersao && e.status !== 404) throw new ErroVersao(422, "Esta pasta é grande demais para virar um site. Use uma pasta só do projeto.");
      throw e;
    }
  }

  // ---------- Falar com a Cloudflare ----------

  type Metodo = Parameters<Pedir>[0];
  const seguro = (nome: string) => encodeURIComponent(nome);
  const deuCerto = (r: Resposta) => r.status >= 200 && r.status < 300 && r.dados?.success === true;
  const codigoDe = (r: Resposta): number => (Number.isInteger(r.dados?.errors?.[0]?.code) ? r.dados.errors[0].code : 0);
  const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  /** Queda e erro do servidor valem outra tentativa, com calma entre elas. */
  async function insistir(f: () => Promise<Resposta>): Promise<Resposta> {
    for (let i = 1; ; i++) {
      const r = await f();
      if ((r.status !== 0 && r.status < 500) || i >= TENTATIVAS || encerrado) return r;
      await esperar(tempos.entre * i);
    }
  }
  /** O que uma recusa quer dizer para o aluno. No log, só o número. */
  async function motivoDe(r: Resposta, etapa: string): Promise<Parou> {
    registrar(`${etapa}: a Cloudflare respondeu ${r.status}${codigoDe(r) ? `, código ${codigoDe(r)}` : ""}`);
    if (r.status === 0) return parar("sem-internet");
    if (r.status === 429) return parar("calma");
    if (r.status >= 500) return parar("fora-do-ar");
    if ((r.status === 401 || r.status === 403) && r.dados?.success === false) return parar(await d.nuvem.recusado());
    return parar("recusou");
  }

  interface Destino {
    token: string;
    conta: string;
    nome: string;
    ramo: string;
    r: Registro;
  }
  const lerProjeto = (x: any) => {
    const lido = z.object({ id: texto, name: nomeDeSite, subdomain: z.string().transform((s) => `https://${s}`).pipe(enderecoPublicado), production_branch: z.string().regex(/^[\w./-]{1,100}$/).catch("main") }).safeParse(x);
    return lido.success ? { ...lido.data, doGit: !!x.source, vazio: !x.canonical_deployment && !x.latest_deployment } : undefined;
  };

  /** Acha ou cria o projeto na conta, sem nunca pegar um que não é deste sem o aluno confirmar pelo nome. */
  async function destinoDe(pasta: string, pedido: { nome?: string; sobrescrever?: string }): Promise<Destino> {
    const acesso = await d.nuvem.acesso();
    if ("falta" in acesso) throw parar(acesso.falta);
    const { token, conta: { id: conta } } = acesso;
    const { atual: antes, criando } = registros.get(chaveDa(pasta)) ?? {};
    const nome = pedido.nome ?? antes?.nome;
    if (!nome) throw parar("falhou");
    if (!pedido.nome && antes && antes.conta !== conta) throw parar("outra-conta");
    const meu = antes && antes.conta === conta && antes.nome === nome ? antes : undefined;
    const base = `/accounts/${conta}/pages/projects`;
    const pronto = (p: NonNullable<ReturnType<typeof lerProjeto>>, daqui: boolean): Destino => {
      const r: Registro = { conta, nome, id: p.id, endereco: p.subdomain, daqui, ...(meu?.id === p.id && meu.ultima && { ultima: meu.ultima }) };
      anotar(pasta, { atual: r });
      return { token, conta, nome, ramo: p.production_branch, r };
    };

    const achado = await insistir(() => api("GET", `${base}/${seguro(nome)}`, { chave: token }));
    if (deuCerto(achado)) {
      const p = lerProjeto(achado.dados.result);
      if (!p || p.name !== nome) throw parar("falhou");
      if (p.doGit) throw parar("ligado-ao-git", nome);
      if (meu?.id === p.id) return pronto(p, meu.daqui);
      // O Codey ia criar este nome quando parou, e o projeto está vazio: nasceu dali, e não há nada para trocar.
      if (criando?.conta === conta && criando.nome === nome && p.vazio) return pronto(p, true);
      if (pedido.sobrescrever !== nome) throw parar("nome-existe", nome);
      return pronto(p, false);
    }
    if (achado.status !== 404) throw await motivoDe(achado, "procurar o site");
    // A intenção vai para o disco antes: se o app fechar no meio, dá para reconhecer o projeto depois.
    anotar(pasta, { ...(antes && { atual: antes }), criando: { conta, nome } });
    const criado = await api("POST", base, { chave: token, corpo: { name: nome, production_branch: "main" } });
    const p = deuCerto(criado) ? lerProjeto(criado.dados.result) : undefined;
    if (p) return pronto(p, true);
    // Sem resposta, o projeto pode ter nascido: a intenção fica, e a próxima tentativa o reconhece.
    if (criado.status === 0 || criado.status >= 500) throw await motivoDe(criado, "criar o site");
    anotar(pasta, antes && { atual: antes });
    if ([401, 403, 429].includes(criado.status)) throw await motivoDe(criado, "criar o site");
    registrar(`criar o site: a Cloudflare respondeu ${criado.status}${codigoDe(criado) ? `, código ${codigoDe(criado)}` : ""}`);
    throw parar(criado.status === 409 ? "nome-ocupado" : "recusou", nome);
  }

  async function enviarArquivos(t: Andamento, x: Destino, arquivos: ArquivoDoSite[], marcas: string[]): Promise<void> {
    const caminho = `/accounts/${x.conta}/pages/projects/${seguro(x.nome)}/upload-token`;
    let passe = "";
    const novoPasse = async () => {
      const r = await insistir(() => api("GET", caminho, { chave: x.token }));
      if (!deuCerto(r) || typeof r.dados.result?.jwt !== "string" || !/^[\w.-]{10,4000}$/.test(r.dados.result.jwt)) throw await motivoDe(r, "pedir o envio");
      passe = r.dados.result.jwt;
    };
    await novoPasse();
    /** O passe de envio dura pouco: se vencer no meio, pede outro uma vez. */
    const comPasse = async (rota: string, corpo: unknown): Promise<Resposta> => {
      const vai = () => insistir(() => apiDeEnvio("POST", `/pages/assets/${rota}`, { chave: passe, corpo }));
      let r = await vai();
      if (r.status === 401 || r.status === 403) await novoPasse(), (r = await vai());
      if (!deuCerto(r)) throw await motivoDe(r, "enviar os arquivos");
      return r;
    };

    const porMarca = new Map(marcas.map((m, i) => [m, arquivos[i]!]));
    const todas = [...porMarca.keys()];
    const falta = await comPasse("check-missing", { hashes: todas });
    if (!Array.isArray(falta.dados.result)) throw parar("falhou");
    const pedidas = new Set(falta.dados.result);
    const enviar = todas.filter((m) => pedidas.has(m));
    t.fase = "enviando";
    t.arquivos = enviar.length;
    t.bytes = enviar.reduce((n, m) => n + porMarca.get(m)!.bytes.length, 0);
    for (let i = 0; i < enviar.length; ) {
      if (d.nuvem.contaAtual()?.id !== x.conta) throw parar("sem-login"); // o aluno saiu no meio
      const lote: string[] = [];
      let peso = 0;
      while (i < enviar.length && lote.length < LOTE_ARQUIVOS && (!lote.length || peso + porMarca.get(enviar[i]!)!.bytes.length <= LOTE_BYTES)) {
        peso += porMarca.get(enviar[i]!)!.bytes.length;
        lote.push(enviar[i++]!);
      }
      await comPasse("upload", lote.map((m) => {
        const a = porMarca.get(m)!;
        return { key: m, value: a.bytes.toString("base64"), metadata: { contentType: TIPOS[extname(a.caminho).toLowerCase()] ?? "application/octet-stream" }, base64: true };
      }));
      t.enviados += lote.length;
      t.bytesEnviados += peso;
    }
    await comPasse("upsert-hashes", { hashes: todas });
  }

  /** O endereço mostra esta publicação? Vale a página igual à enviada, ou a Cloudflare dizer que é ela que está no ar. */
  async function respondeu(x: Destino, implantacao: string, inicio: Buffer | undefined): Promise<boolean | "falhou"> {
    const base = `/accounts/${x.conta}/pages/projects/${seguro(x.nome)}`;
    const i = await api("GET", `${base}/deployments/${seguro(implantacao)}`, { chave: x.token });
    const etapa = i.dados?.result?.latest_stage;
    if (deuCerto(i) && ["failure", "canceled"].includes(etapa?.status)) return "falhou";
    if (!deuCerto(i) || etapa?.name !== "deploy" || etapa?.status !== "success") return false;
    const pagina = await visitar(x.r.endereco);
    if (!pagina) return false;
    if (inicio) return pagina.equals(inicio);
    // Uma opção da conta pode acrescentar algo à página (as estatísticas da Cloudflare, por exemplo).
    const p = await api("GET", base, { chave: x.token });
    return deuCerto(p) && p.dados.result?.canonical_deployment?.id === implantacao;
  }
  async function visitar(endereco: string): Promise<Buffer | undefined> {
    try {
      const onde = d.app.teste ? `${d.app.teste}/site/${new URL(endereco).hostname}/` : `${endereco}/`;
      const r = await fetch(`${onde}?codey=${randomBytes(6).toString("hex")}`, { redirect: "error", signal: AbortSignal.timeout(15_000), headers: { "User-Agent": CABECALHOS["User-Agent"], "Cache-Control": "no-cache" } });
      if (r.status !== 200 || !/^text\/html\b/i.test(r.headers.get("content-type") ?? "")) return void (await r.body?.cancel());
      const b = Buffer.from(await r.arrayBuffer());
      return b;
    } catch {
      return undefined;
    }
  }

  /** Espera o endereço responder. Devolve false se demorar: a publicação continua valendo, e dá para conferir depois. */
  async function testar(id: string, pasta: string, x: Destino, implantacao: string, inicio: Buffer | undefined, prazo: number): Promise<boolean> {
    const fim = Date.now() + prazo;
    // Nos primeiros instantes a página antiga ainda pode aparecer: só depois de um tempo deixa de exigir a igual.
    for (const igualAte = Date.now() + prazo / 4; ; ) {
      const r = await respondeu(x, implantacao, Date.now() < igualAte ? inicio : undefined);
      if (r === "falhou") throw parar("recusou");
      if (r) break;
      if (Date.now() > fim || encerrado) return false;
      await esperar(tempos.entre);
    }
    const agora = atualDe(pasta);
    if (agora?.ultima?.id !== implantacao || agora.ultima.confirmada) return true;
    anotar(pasta, { atual: { ...agora, ultima: { ...agora.ultima, confirmada: true } } });
    // Enquanto publicava, o projeto pode ter saído do painel, e outro ter ficado com o id dele.
    if (ehDe(id, pasta)) d.aoPublicar(id, agora.endereco);
    return true;
  }

  // ---------- Publicar ----------

  async function trabalhar(id: string, pasta: string, pacote: Pacote, pedido: { nome?: string; sobrescrever?: string }, t: Andamento): Promise<void> {
    const x = await destinoDe(pasta, pedido);
    const marcas: string[] = [];
    for (const a of pacote.conteudo) {
      marcas.push(marcaDaCloudflare(a));
      await new Promise((ok) => setImmediate(ok)); // solta a vez para o resto do Codey
    }
    await enviarArquivos(t, x, pacote.conteudo, marcas);
    if (d.nuvem.contaAtual()?.id !== x.conta) throw parar("sem-login");
    t.fase = "publicando";
    const corpo = new FormData();
    corpo.set("manifest", JSON.stringify(Object.fromEntries(pacote.conteudo.map((a, i) => [`/${a.caminho}`, marcas[i]]))));
    corpo.set("branch", x.ramo);
    const r = await api("POST", `/accounts/${x.conta}/pages/projects/${seguro(x.nome)}/deployments`, { chave: x.token, corpo });
    const implantacao = texto.safeParse(r.dados?.result?.id);
    if (!deuCerto(r) || !implantacao.success) throw await motivoDe(r, "publicar");
    anotar(pasta, { atual: { ...x.r, ultima: { id: implantacao.data, marca: pacote.marca, ...(pacote.pasta !== undefined && { pasta: pacote.pasta }), quando: Date.now(), confirmada: false } } });
    t.fase = "testando";
    await testar(id, pasta, x, implantacao.data, pacote.conteudo.find((a) => a.caminho === "index.html")!.bytes, tempos.prazo);
  }

  /** Confere e lê tudo na hora; o envio segue sozinho e a tela acompanha pelo andamento. */
  async function publicar(id: string, bruto: { marca?: unknown; pasta?: unknown; nome?: unknown; confirmo?: unknown; sobrescrever?: unknown }): Promise<Andamento> {
    if (rodando(id)) throw new ErroVersao(409, "Este projeto já está sendo publicado. Espere terminar.");
    const p = projeto(id);
    if (!d.nuvem.contaAtual()) throw new ErroVersao(409, FALHAS["sem-login"], { semLogin: true });
    const antes = atualDe(p.pasta);
    let nome: string | undefined;
    if (bruto.nome !== undefined || !antes) {
      const lido = nomeDeSite.safeParse(typeof bruto.nome === "string" ? bruto.nome.trim() : "");
      if (!lido.success) throw new ErroVersao(400, "Use de 3 a 58 letras minúsculas sem acento, números e traço. Não comece nem termine com traço.", { campo: "nome" });
      nome = lido.data;
      if (bruto.confirmo !== true) throw new ErroVersao(400, "Confirme que qualquer pessoa com o link vai poder ver a página.", { campo: "confirmo" });
    }
    const escolhida = typeof bruto.pasta === "string" && bruto.pasta.length <= 20 ? bruto.pasta : undefined;
    const t: Andamento = { fase: "conferindo", arquivos: 0, enviados: 0, bytes: 0, bytesEnviados: 0 };
    trabalhos.set(id, t);
    let pacote: Pacote;
    try {
      pacote = await d.versoes.mudar(id, () => montarPacote(p.pasta, escolhida));
      if (pacote.marca !== bruto.marca) throw new ErroVersao(409, "Os arquivos mudaram depois que a lista apareceu. Confira a lista nova e publique de novo.", { mudou: true });
      const achados: Achado[] = [];
      for (const a of pacote.conteudo) {
        achados.push(...(await procurarSegredos(a.caminho, a.bytes)));
        if (achados.length >= 30) break;
      }
      if (achados.length) throw barrado(achados, "Nada foi publicado.");
    } catch (e) {
      trabalhos.delete(id);
      throw e;
    }
    void trabalhar(id, p.pasta, pacote, { ...(nome && { nome }), ...(typeof bruto.sobrescrever === "string" && { sobrescrever: bruto.sobrescrever.trim() }) }, t)
      .then(() => void (t.fase = "pronto"))
      .catch((e: unknown) => {
        if (!(e instanceof Parou)) registrar(`falha inesperada: ${(e as Error).name}`);
        t.falha = e instanceof Parou ? e.falha : { motivo: "falhou", texto: FALHAS.falhou };
        t.fase = "falhou";
      });
    return { ...t };
  }

  /** "Conferir de novo": o endereço demorou, ou o app fechou antes de ele responder. */
  async function conferir(id: string): Promise<EstadoPublicar> {
    const p = projeto(id);
    const r = atualDe(p.pasta);
    if (rodando(id) || !r?.ultima || r.ultima.confirmada) return estado(id);
    const acesso = await d.nuvem.acesso();
    if ("falta" in acesso) throw new ErroVersao(409, FALHAS[acesso.falta]);
    if (acesso.conta.id !== r.conta) throw new ErroVersao(409, FALHAS["outra-conta"]);
    // A página pode ter mudado aqui depois do envio: sem os bytes, vale a Cloudflare dizer que é esta que está no ar.
    const x: Destino = { token: acesso.token, conta: r.conta, nome: r.nome, ramo: "main", r };
    try {
      await testar(id, p.pasta, x, r.ultima.id, undefined, 0);
    } catch (e) {
      if (e instanceof Parou) throw new ErroVersao(502, e.falha.texto);
      throw e;
    }
    return estado(id);
  }

  /** Tira do ar apagando o projeto na Cloudflare. Só o que este Codey criou, e só se ainda for o mesmo. */
  async function tirar(id: string, bruto: unknown): Promise<EstadoPublicar> {
    const p = projeto(id);
    const r = atualDe(p.pasta);
    if (rodando(id)) throw new ErroVersao(409, "Espere a publicação terminar.");
    if (!r) throw new ErroVersao(404, "Este projeto não está no ar.");
    if (!r.daqui) throw new ErroVersao(403, "Este site já existia antes do Codey. Para tirar do ar, use o painel da Cloudflare.");
    if (bruto !== r.nome) throw new ErroVersao(400, "Confirme o nome do site que vai sair do ar.");
    const acesso = await d.nuvem.acesso();
    if ("falta" in acesso) throw new ErroVersao(409, acesso.falta === "sem-login" ? "Entre na Cloudflare para tirar do ar." : FALHAS["sem-internet"]);
    if (acesso.conta.id !== r.conta) throw new ErroVersao(409, "Este site é de outra conta da Cloudflare. Entre com ela para tirar do ar.");
    const caminho = `/accounts/${r.conta}/pages/projects/${seguro(r.nome)}`;
    const achado = await insistir(() => api("GET", caminho, { chave: acesso.token }));
    if (achado.status !== 404) {
      if (!deuCerto(achado)) throw new ErroVersao(502, (await motivoDe(achado, "tirar do ar")).falha.texto.replace("publique", "tente"));
      if (achado.dados.result?.id !== r.id) throw new ErroVersao(409, "O site com este nome na Cloudflare não é mais o que o Codey criou. Não mexi nele. Use o painel da Cloudflare.");
      const saiu = await api("DELETE", caminho, { chave: acesso.token });
      if (!deuCerto(saiu) && saiu.status !== 404) {
        registrar(`tirar do ar: a Cloudflare respondeu ${saiu.status}`);
        throw new ErroVersao(502, saiu.status === 0 ? "Perdi a conexão e não sei se o site saiu do ar. Tente de novo." : "A Cloudflare não deixou tirar por aqui. Abra o painel dela, entre no site e use Settings, Delete project.");
      }
    }
    anotar(p.pasta);
    trabalhos.delete(id);
    d.aoTirar(id);
    return estado(id);
  }

  return {
    estado,
    publicar,
    conferir,
    tirar,
    andamento: (id: string): Andamento | null => (trabalhos.has(id) ? { ...trabalhos.get(id)! } : null),
    /** Saiu do painel. O que já estava indo termina, mas um projeto novo com o mesmo id não herda o andamento. */
    esquecer: (id: string) => void trabalhos.delete(id),
    encerrar: () => void (encerrado = true),
  };
}
export type Publicar = ReturnType<typeof criarPublicar>;
