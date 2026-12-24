import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, afterEach, beforeEach, test } from "node:test";
import { cofreFalso, esperar } from "../portal/ponte-falsa.js";
import { chaveFalsa, conteudo, escrever, novaPasta } from "../versoes/de-teste.js";
import { ErroVersao } from "../versoes/git-seguro.js";
import { criarVersoes } from "../versoes/versoes.js";
import { cloudflareApp } from "./cloudflare-app.js";
import { cloudflareFalsa, CONTA, OUTRA, type CloudflareFalsa } from "./cloudflare-falsa.js";
import { criarNuvem } from "./conta.js";
import { criarPublicar } from "./publicar.js";

let f: CloudflareFalsa;
const log: string[] = [];
const tokens: string[] = [];
beforeEach(async () => {
  f = await cloudflareFalsa();
  tokens.push(f.token);
});
const fechar: (() => void)[] = [];
afterEach(async () => {
  for (const x of fechar.splice(0)) x();
  await f.fechar();
});
after(() => {
  const tudo = log.join("\n");
  assert.ok(!tudo.includes("TEXTO-CRU") && !tokens.some((t) => tudo.includes(t)), "nem o token nem o texto da Cloudflare no log");
});

const pagina = (t = "Oi") => `<!doctype html><meta charset="utf-8"><title>${t}</title><h1>${t}</h1>`;
async function montar(op: { pasta?: string; dados?: string; entrar?: boolean; prazo?: number } = {}) {
  const pasta = op.pasta ?? novaPasta();
  if (!op.pasta) escrever(pasta, { "index.html": pagina(), "estilo.css": "h1{color:red}" });
  const dados = op.dados ?? novaPasta("dados");
  const app = cloudflareApp(4780, { CODEY_TESTE_CLOUDFLARE: f.url });
  const cofre = cofreFalso();
  const nuvem = criarNuvem({ app, cofre, registrar: (t) => log.push(t) });
  if (op.entrar !== false) await nuvem.colar(f.token);
  const x = { ocupado: false, publicou: [] as string[], tirou: 0, pasta };
  const versoes = criarVersoes({ projeto: (id) => (id === "p" ? { id, nome: "Página do João", pasta: x.pasta } : undefined), ocupado: () => x.ocupado });
  const p = criarPublicar({
    app, nuvem, versoes, arquivo: join(dados, "publicacoes.json"), registrar: (t) => log.push(t),
    aoPublicar: (_id, e) => x.publicou.push(e), aoTirar: () => x.tirou++, tempos: { entre: 10, prazo: op.prazo ?? 1500 },
  });
  fechar.push(() => (p.encerrar(), nuvem.encerrar()));
  const fim = async () => {
    await esperar("o fim da publicação", () => ["pronto", "falhou"].includes(p.andamento("p")?.fase ?? ""), 8000);
    return p.andamento("p")!;
  };
  const marca = async (escolhida?: string) => (await p.estado("p", escolhida)).site!.marca;
  /** A primeira vez, com nome e confirmação; ou de novo, sem nada. */
  const publicar = async (extra: object = { nome: "pagina-do-joao", confirmo: true }) => (await p.publicar("p", { marca: await marca(), ...extra }), fim());
  return { p, pasta, dados, nuvem, cofre, x, fim, marca, publicar };
}
const recusa = (p: Promise<unknown>, re: RegExp) => assert.rejects(p, (e) => (assert.ok(e instanceof ErroVersao && re.test(e.message), String(e)), true));

test("primeira vez: cria, envia só o site, confere o endereço e conta uma vez que publicou", async () => {
  const m = await montar();
  escrever(m.pasta, { ".env": "SENHA=x1y2z3w4", "README.md": "nota" });
  assert.equal((await m.p.estado("p")).nomeSugerido, "pagina-do-joao");
  assert.equal((await m.publicar()).fase, "pronto");
  const e = await m.p.estado("p");
  assert.deepEqual([e.publicado!.endereco, e.publicado!.mudou, e.publicado!.esperando, e.publicado!.daqui], ["https://pagina-do-joao.pages.dev", false, false, true]);
  assert.deepEqual(f.noAr("pagina-do-joao"), ["/estilo.css", "/index.html"]);
  assert.deepEqual(m.x.publicou, ["https://pagina-do-joao.pages.dev"]);
  assert.ok(!Buffer.concat(f.recebido).includes(Buffer.from("x1y2z3w4")));
  await m.p.conferir("p");
  assert.equal(m.x.publicou.length, 1);
});

test("de novo no mesmo endereço: só o que mudou é enviado, e a tela sabe que há mudança", async () => {
  const m = await montar();
  await m.publicar();
  escrever(m.pasta, { "index.html": pagina("Nova") });
  assert.equal((await m.p.estado("p")).publicado!.mudou, true);
  const antes = f.pedidos.length;
  const t = await m.publicar({});
  assert.deepEqual([t.fase, t.enviados], ["pronto", 1]);
  assert.ok(!f.pedidos.slice(antes).some((x) => x.metodo === "POST" && x.caminho.endsWith("/projects")));
  assert.equal((await m.p.estado("p")).publicado!.mudou, false);
  assert.equal(await (await fetch(`${f.url}/site/pagina-do-joao.pages.dev/`)).text(), pagina("Nova"));
  assert.equal(m.x.publicou.length, 2);
});

test("o token não aparece em arquivo, estado nem ambiente", async () => {
  const m = await montar();
  await m.publicar();
  for (const x of [...Object.values(conteudo(m.dados)), ...Object.values(conteudo(m.pasta)), JSON.stringify([await m.p.estado("p"), m.nuvem.estado(), m.p.andamento("p")]), JSON.stringify(process.env), process.argv.join(" ")]) assert.ok(!x.includes(f.token));
  assert.ok(m.cofre.dados.get("cloudflare")!.includes(f.token));
});

test("segredo nos bytes que iriam: nada sai, e diz arquivo e linha", async () => {
  const m = await montar();
  escrever(m.pasta, { "app.js": `const a = 1;\nconst k = "${chaveFalsa}";\n` });
  const antes = f.pedidos.length;
  const marca = await m.marca();
  await assert.rejects(m.p.publicar("p", { marca, nome: "pagina", confirmo: true }), (e) => {
    assert.ok(e instanceof ErroVersao && e.status === 422 && /Nada foi publicado/.test(e.message));
    const [a] = (e.dados as { achados: { arquivo: string; linha: number }[] }).achados;
    assert.deepEqual([a!.arquivo, a!.linha], ["app.js", 2]);
    assert.ok(!JSON.stringify(e.dados).includes(chaveFalsa));
    return true;
  });
  assert.equal(f.pedidos.length, antes);
  assert.equal(m.p.andamento("p"), null);
});

test("arquivo que muda: depois da lista, recusa; depois da conferência, vai o que foi conferido", async () => {
  const m = await montar();
  const marca = await m.marca();
  escrever(m.pasta, { "estilo.css": "h1{color:blue}" });
  await recusa(m.p.publicar("p", { marca, nome: "pagina", confirmo: true }), /mudaram depois que a lista/);
  f.atraso = 15;
  await m.p.publicar("p", { marca: await m.marca(), nome: "pagina", confirmo: true });
  // Já conferido e lido: o segredo que entra agora não pode ir junto.
  escrever(m.pasta, { "index.html": pagina(chaveFalsa), "estilo.css": chaveFalsa });
  assert.equal((await m.fim()).fase, "pronto");
  assert.ok(!Buffer.concat(f.recebido).includes(Buffer.from(Buffer.from(chaveFalsa).toString("base64").slice(4, 40))));
  assert.equal(await (await fetch(`${f.url}/site/pagina.pages.dev/`)).text(), pagina());
  assert.equal((await m.p.estado("p")).publicado!.mudou, true);
});

test("site que já existia na conta: nunca é trocado sem digitar o nome, e depois só o painel tira do ar", async () => {
  const alheio = f.criar("loja");
  f.guardados.set("x", { bytes: Buffer.from("loja do aluno"), tipo: "text/html" });
  alheio.implantacoes.push({ id: "antiga", arquivos: new Map([["/index.html", "x"]]), vistas: 0, estado: "success" });
  const m = await montar();
  for (const extra of [{}, { sobrescrever: "sim" }, { sobrescrever: true }]) {
    const t = await m.publicar({ nome: "loja", confirmo: true, ...extra });
    assert.deepEqual([t.fase, t.falha?.motivo, t.falha?.nome], ["falhou", "nome-existe", "loja"]);
  }
  assert.deepEqual([alheio.implantacoes.length, (await m.p.estado("p")).publicado], [1, undefined]);
  assert.equal((await m.publicar({ nome: "loja", confirmo: true, sobrescrever: "loja" })).fase, "pronto");
  assert.equal((await m.p.estado("p")).publicado!.daqui, false);
  await recusa(m.p.tirar("p", "loja"), /já existia antes do Codey/);
  assert.ok(f.projetos.has(`${CONTA}/loja`));
});

test("site ligado ao Git é recusado, mesmo digitando o nome", async () => {
  f.criar("blog", { source: { type: "github" } });
  const m = await montar();
  assert.equal((await m.publicar({ nome: "blog", confirmo: true, sobrescrever: "blog" })).falha?.motivo, "ligado-ao-git");
});

test("projeto apagado e recriado na Cloudflare com o mesmo nome não é mais deste: pede o nome de novo", async () => {
  const m = await montar();
  await m.publicar();
  f.projetos.clear();
  f.criar("pagina-do-joao");
  assert.equal((await m.publicar({})).falha?.motivo, "nome-existe");
  await recusa(m.p.tirar("p", "pagina-do-joao"), /não é mais o que o Codey criou/);
  assert.equal(f.projetos.size, 1);
});

test("nome inválido, sem confirmar, IA mexendo, sem login ou já publicando: não começa", async () => {
  const m = await montar();
  const marca = await m.marca();
  for (const nome of ["", "ab", "Página", "minha pagina", "-nave", "nave-", "a".repeat(59), "a/b", undefined]) await recusa(m.p.publicar("p", { marca, nome, confirmo: true }), /De 3|de 3 a 58/);
  await recusa(m.p.publicar("p", { marca, nome: "nave" }), /qualquer pessoa com o link/);
  m.x.ocupado = true;
  await recusa(m.p.publicar("p", { marca, nome: "nave", confirmo: true }), /A IA está mexendo/);
  m.x.ocupado = false;
  await recusa((await montar({ entrar: false })).p.publicar("p", { marca, nome: "nave", confirmo: true }), /Entre de novo/);
  await recusa(m.p.publicar("outro", { marca }), /não encontrado/);
  f.atraso = 20;
  await m.p.publicar("p", { marca, nome: "nave", confirmo: true });
  await recusa(m.p.publicar("p", { marca, nome: "nave", confirmo: true }), /já está sendo publicado/);
  await m.fim();
});

test("cada falha tem um motivo próprio, e repetir termina sem enviar tudo de novo", async () => {
  for (const [falha, motivo] of [
    [{ rota: /POST .*\/upload$/, status: 0, vezes: 3 }, "sem-internet"],
    [{ rota: /POST .*\/upload$/, status: 500, vezes: 3 }, "fora-do-ar"],
    [{ rota: /POST .*\/upload$/, status: 429, vezes: 1 }, "calma"],
    [{ rota: /POST .*\/deployments$/, status: 0, vezes: 1 }, "sem-internet"],
    [{ rota: /POST .*\/deployments$/, status: 400, vezes: 1 }, "recusou"],
    [{ rota: /POST .*\/projects$/, status: 403, vezes: 1 }, "sem-permissao"],
    [{ rota: /POST .*\/projects$/, status: 409, vezes: 1 }, "nome-ocupado"],
  ] as const) {
    const m = await montar();
    f.projetos.clear();
    f.guardados.clear();
    f.falhar = [{ ...falha }];
    const t = await m.publicar();
    assert.deepEqual([t.fase, t.falha?.motivo], ["falhou", motivo], String(falha.rota));
    assert.ok(!/TEXTO-CRU/.test(JSON.stringify(t)) && t.falha!.texto.length > 30);
    assert.equal(m.x.publicou.length, 0);
    const de = await m.publicar();
    assert.deepEqual([de.fase, m.x.publicou.length], ["pronto", 1], String(falha.rota));
  }
});

test("queda depois de a Cloudflare criar o site: a próxima tentativa reconhece o próprio site, mesmo reabrindo o app", async () => {
  const m = await montar();
  f.falhar = [{ rota: /POST .*\/projects$/, status: "depois", vezes: 1 }];
  assert.equal((await m.publicar()).falha?.motivo, "sem-internet");
  assert.equal(f.projetos.size, 1);
  const de = await montar({ pasta: m.pasta, dados: m.dados });
  assert.equal((await de.publicar()).fase, "pronto");
  assert.equal((await de.p.estado("p")).publicado!.daqui, true);
});

test("passe de envio que vence no meio é trocado uma vez", async () => {
  const m = await montar();
  f.falhar = [{ rota: /POST .*\/upload$/, status: 403, vezes: 1 }];
  assert.equal((await m.publicar()).fase, "pronto");
  assert.equal(f.pedidos.filter((x) => x.caminho.endsWith("/upload-token")).length, 2);
});

test("token cancelado no meio do uso: sai do cofre e a tela pede para entrar", async () => {
  const m = await montar();
  await m.publicar();
  f.situacao = "disabled";
  assert.equal((await m.publicar({})).falha?.motivo, "sem-login");
  assert.deepEqual([m.cofre.dados.size, m.nuvem.estado().aviso], [0, "expirou"]);
  assert.equal((await m.p.estado("p")).publicado!.endereco, "https://pagina-do-joao.pages.dev", "o endereço continua na tela");
});

test("sair no meio da publicação para o envio", async () => {
  const m = await montar();
  f.atraso = 30;
  await m.p.publicar("p", { marca: await m.marca(), nome: "nave", confirmo: true });
  await m.nuvem.sair();
  assert.equal((await m.fim()).falha?.motivo, "sem-login");
  assert.deepEqual(f.noAr("nave"), []);
});

test("endereço que demora: não conta como publicado até responder, e dá para conferir depois de reabrir", async () => {
  const m = await montar({ prazo: 60 });
  f.enderecoFora = true;
  assert.equal((await m.publicar()).fase, "pronto");
  assert.deepEqual([(await m.p.estado("p")).publicado!.esperando, m.x.publicou.length], [true, 0]);
  const de = await montar({ pasta: m.pasta, dados: m.dados });
  await de.p.conferir("p");
  assert.equal(de.x.publicou.length, 0);
  f.enderecoFora = false;
  assert.equal((await de.p.conferir("p")).publicado!.esperando, false);
  assert.equal(de.x.publicou.length, 1);
});

test("a publicação e o endereço levam um tempo: espera os dois", async () => {
  const m = await montar();
  f.demora = 3;
  f.demoraEndereco = 3;
  assert.equal((await m.publicar()).fase, "pronto");
  assert.equal(m.x.publicou.length, 1);
});

test("o endereço verdadeiro é o que a Cloudflare deu, mesmo com sufixo", async () => {
  f.comSufixo = true;
  const m = await montar();
  await m.publicar();
  assert.deepEqual(m.x.publicou, ["https://pagina-do-joao-7xk.pages.dev"]);
});

test("resposta estranha no lugar do endereço não vira link", async () => {
  f.criar("nave", { subdomain: "mal.example" });
  const m = await montar();
  assert.equal((await m.publicar({ nome: "nave", confirmo: true, sobrescrever: "nave" })).falha?.motivo, "falhou");
  assert.equal((await m.p.estado("p")).publicado, undefined);
});

test("outra conta: não publica por cima, e um endereço novo na conta atual funciona", async () => {
  f.contas.push({ id: OUTRA, name: "Outra" });
  const m = await montar({ entrar: false });
  await m.nuvem.colar(f.token);
  await m.nuvem.escolher(CONTA);
  await m.publicar();
  await m.nuvem.sair();
  await m.nuvem.colar(f.token);
  await m.nuvem.escolher(OUTRA);
  assert.equal((await m.p.estado("p")).publicado!.outraConta, true);
  assert.equal((await m.publicar({})).falha?.motivo, "outra-conta");
  await recusa(m.p.tirar("p", "pagina-do-joao"), /outra conta/);
  assert.equal((await m.publicar({ nome: "pagina-nova", confirmo: true })).fase, "pronto");
  assert.ok(f.projetos.has(`${CONTA}/pagina-do-joao`) && f.projetos.has(`${OUTRA}/pagina-nova`));
});

test("nome novo que falha não perde o endereço antigo", async () => {
  const m = await montar();
  await m.publicar();
  for (const status of [0, 409] as const) {
    f.falhar = [{ rota: /POST .*\/projects$/, status, vezes: 1 }];
    assert.equal((await m.publicar({ nome: "outro-nome", confirmo: true })).fase, "falhou");
    assert.equal((await m.p.estado("p")).publicado!.nome, "pagina-do-joao");
  }
});

test("tirar do ar: só com o nome certo, some da Cloudflare e avisa uma vez", async () => {
  const m = await montar();
  await m.publicar();
  await recusa(m.p.tirar("p", undefined), /Confirme o nome/);
  f.falhar = [{ rota: /^DELETE/, status: 400, vezes: 1 }];
  await recusa(m.p.tirar("p", "pagina-do-joao"), /painel/);
  assert.equal(m.x.tirou, 0);
  assert.equal((await m.p.tirar("p", "pagina-do-joao")).publicado, undefined);
  assert.deepEqual([f.projetos.size, m.x.tirou], [0, 1]);
  await recusa(m.p.tirar("p", "pagina-do-joao"), /não está no ar/);
});

test("projeto que saiu do painel durante a publicação: outro com o mesmo id não herda o andamento nem o passo", async () => {
  const m = await montar();
  await m.p.publicar("p", { marca: await m.marca(), nome: "pagina-do-joao", confirmo: true });
  m.p.esquecer("p");
  m.x.pasta = novaPasta();
  escrever(m.x.pasta, { "index.html": pagina("Outro") });
  assert.equal(m.p.andamento("p"), null);
  await esperar("a publicação antiga terminar", () => existsSync(join(m.dados, "publicacoes.json")) && /"confirmada":true/.test(readFileSync(join(m.dados, "publicacoes.json"), "utf8")), 8000);
  assert.deepEqual([m.x.publicou, (await m.p.estado("p")).publicado], [[], undefined]);
});

test("arquivo de publicações estragado ou de outra forma não impede publicar", async () => {
  const dados = novaPasta("dados");
  for (const ruim of ["{", "[]", JSON.stringify({ x: { atual: { endereco: "https://mal.example" } } })]) {
    writeFileSync(join(dados, "publicacoes.json"), ruim);
    const m = await montar({ dados });
    assert.equal((await m.p.estado("p")).publicado, undefined);
  }
});

for (const modelo of readdirSync(new URL("../../modelos", import.meta.url)))
  test(`modelo ${modelo}: publicado, tudo que ele pede existe no endereço, por caminho relativo`, async () => {
    const pasta = novaPasta(modelo);
    const { cpSync } = await import("node:fs");
    cpSync(new URL(`../../modelos/${modelo}`, import.meta.url), pasta, { recursive: true });
    const m = await montar({ pasta });
    const e = await m.p.estado("p");
    assert.deepEqual([e.problema, e.site!.avisos], [undefined, []]);
    assert.ok(!e.site!.arquivos.some((a) => a.caminho === "painel.json"));
    assert.equal((await m.publicar({ nome: modelo.padEnd(3, "x"), confirmo: true })).fase, "pronto");
    const no = `${f.url}/site/${modelo}.pages.dev/`;
    const html = await (await fetch(no)).text();
    assert.match(html, /name="viewport"/);
    for (const a of e.site!.arquivos.filter((x) => x.caminho !== "index.html")) {
      const r = await fetch(no + a.caminho);
      assert.ok(Buffer.from(await r.arrayBuffer()).equals(readFileSync(join(pasta, a.caminho))), a.caminho);
    }
    // Endereço que não existe mostra o começo da página: por isso nada aqui pode depender de um 404.
    assert.equal(await (await fetch(`${no}nao-existe`)).text(), html);
  });
assert.ok(existsSync(new URL("../../modelos/pagina", import.meta.url)));
