import assert from "node:assert/strict";
import { linkSync, mkdirSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { escrever, novaPasta } from "../versoes/de-teste.js";
import { marcaDaCloudflare } from "./publicar.js";
import { montarPacote, SemSite } from "./pacote.js";

const pagina = "<!doctype html><title>Oi</title><h1>Oi</h1>";
const projeto = (arquivos: Record<string, string | Buffer> = {}) => {
  const p = novaPasta();
  escrever(p, { "index.html": pagina, ...arquivos });
  return p;
};
const vai = async (p: string, pasta?: string) => (await montarPacote(p, pasta)).conteudo.map((x) => x.caminho);
const problema = async (p: string, pasta?: string) => {
  const e = await montarPacote(p, pasta).then(() => assert.fail("devia recusar"), (x) => x);
  assert.ok(e instanceof SemSite, String(e));
  return e;
};

test("a marca de cada arquivo é a da documentação da Cloudflare", () => {
  assert.equal(marcaDaCloudflare({ caminho: "hello.txt", bytes: Buffer.from("Hello, World!") }), "7d210d8a1c7bde2e87e5d0e0a8d701ba");
});

test("só vai o que é do site: ocultos, segredos, trabalho e tipos estranhos ficam, com o motivo", async () => {
  const p = projeto({
    "estilo.css": "h1{}", "fotos/eu.png": Buffer.from([1, 2]), "dados.json": "{}",
    ".env": "A=1", ".git/config": "x", ".vscode/a.json": "{}", ".oculto.html": "x", "producao.env": "A=1", "senhas.txt": "x", "service-account.json": "{}", "chave.pem": "x",
    "node_modules/x/index.js": "x", "functions/api.js": "x", "painel.json": "{}", "README.md": "x", "CLAUDE.md": "x", "vite.config.js": "x", "programa.exe": "x", "soma.test.js": "x",
  });
  assert.equal((await problema(p)).tipo, "servidor"); // tem functions/: a parte da página só vai se o aluno escolher
  const s = await montarPacote(p, "");
  assert.deepEqual(s.conteudo.map((x) => x.caminho), ["dados.json", "estilo.css", "fotos/eu.png", "index.html"]);
  const motivo = new Map(s.fica.map((x) => [x.caminho, x.motivo]));
  for (const [c, re] of [[".env", /senha/], [".git", /oculta/], [".vscode", /oculta/], [".oculto.html", /oculto/], ["producao.env", /senha/], ["senhas.txt", /senha/], ["service-account.json", /senha/], ["chave.pem", /senha/], ["node_modules", /ferramenta/], ["functions", /servidor/], ["painel.json", /trabalho/], ["README.md", /trabalho/], ["programa.exe", /tipo/]] as const)
    assert.match(motivo.get(c) ?? "", re, c);
});

test("arquivo de trabalho que a página usa de verdade vai junto; citado num comentário, não", async () => {
  assert.ok((await vai(projeto({ "a.js": 'fetch("./painel.json")', "painel.json": "{}" }))).includes("painel.json"));
  assert.ok(!(await vai(projeto({ "a.js": "// veja o painel.json do projeto", "painel.json": "{}" }))).includes("painel.json"));
});

test("atalho, junção e arquivo ligado a outro lugar não vão", async () => {
  const fora = novaPasta("fora");
  escrever(fora, { "segredo.txt": "conteúdo de fora", "pasta/a.html": "de fora" });
  const p = projeto();
  symlinkSync(join(fora, "pasta"), join(p, "junta"), "junction");
  linkSync(join(fora, "segredo.txt"), join(p, "ligado.txt"));
  let comAtalho = true;
  try {
    symlinkSync(join(fora, "segredo.txt"), join(p, "atalho.txt"), "file");
  } catch {
    comAtalho = false; // o Windows pede permissão para atalho de arquivo
  }
  const s = await montarPacote(p);
  assert.deepEqual(s.conteudo.map((x) => x.caminho), ["index.html"]);
  assert.equal(s.fica.length, comAtalho ? 3 : 2);
  // A própria pasta pronta também não pode ser uma junção para fora.
  const q = novaPasta();
  escrever(q, { "package.json": '{"scripts":{"build":"vite build"}}' });
  escrever(fora, { "index.html": pagina });
  symlinkSync(fora, join(q, "dist"), "junction");
  assert.deepEqual((await problema(q)).prontas, []);
  await problema(q, "dist");
});

test("projeto que precisa ser montado ou de servidor: explica, e pasta pronta só com escolha", async () => {
  const montado = projeto({ "package.json": '{"scripts":{"build":"vite build"}}', "src/main.jsx": "x" });
  let e = await problema(montado);
  assert.deepEqual([e.tipo, e.prontas], ["montagem", []]);
  escrever(montado, { "dist/index.html": pagina, "dist/assets/a.js": "1" });
  e = await problema(montado);
  assert.deepEqual([e.tipo, e.prontas.map((x: { pasta: string }) => x.pasta)], ["montagem", ["dist"]]);
  assert.deepEqual(await vai(montado, "dist"), ["assets/a.js", "index.html"]);
  for (const mau of ["..", "src", "", "dist/assets"]) await problema(montado, mau);

  const servidor = projeto({ "server.js": "x", "package.json": '{"dependencies":{"express":"1"}}' });
  e = await problema(servidor);
  assert.deepEqual([e.tipo, e.prontas.map((x: { pasta: string }) => x.pasta)], ["servidor", [""]]);
  const s = await montarPacote(servidor, "");
  assert.deepEqual(s.conteudo.map((x) => x.caminho), ["index.html"], "nem o código do servidor nem o package.json vão");
  // Projeto comum com testes no package.json continua direto.
  assert.deepEqual(await vai(projeto({ "package.json": '{"scripts":{"test":"node --test"}}' })), ["index.html"]);
});

test("sem página: diz o nome que falta", async () => {
  const p = novaPasta();
  assert.equal((await problema(p)).tipo, "sem-pagina");
  writeFileSync(join(p, "pagina.html"), pagina);
  assert.match((await problema(p)).message, /index\.html/);
});

test("limites: arquivo acima de 25 MB e arquivos demais", async () => {
  const p = projeto({ "video.mp4": "x" });
  truncateSync(join(p, "video.mp4"), 25 * 1024 * 1024 + 1);
  const e = await problema(p);
  assert.equal(e.tipo, "arquivo-grande");
  assert.match(e.message, /video\.mp4 tem 26 MB/);
  truncateSync(join(p, "video.mp4"), 25 * 1024 * 1024);
  assert.ok((await vai(p)).includes("video.mp4"));
  const q = projeto();
  mkdirSync(join(q, "m"));
  for (let i = 0; i < 5001; i++) writeFileSync(join(q, "m", `${i}.txt`), "");
  assert.equal((await problema(q)).tipo, "muitos-arquivos");
});

test("avisa o que quebraria no celular: maiúscula, caminho do computador, o que não vai e o que não existe", async () => {
  const s = await montarPacote(projeto({
    "index.html": '<img src="Foto.PNG"><img src="sumiu.png"><a href="https://x.test/a.png">x</a><img src="/ok.png"><script src="modelo.glb"></script><img src="ok.png?v=2"><img src="data:image/png;base64,x">',
    "foto.png": "x", "ok.png": "x", "modelo.glb": "x", "a.js": 'const x="file:///C:/a.png"; fetch("http://localhost:3000/api")',
  }));
  assert.equal(s.avisos.length, 5, s.avisos.join("\n"));
  for (const re of [/pede Foto\.PNG, mas o arquivo se chama foto\.png/, /pede sumiu\.png, que não existe/, /pede modelo\.glb, que não vai/, /a\.js usa um arquivo por um caminho/, /localhost/]) assert.ok(s.avisos.some((a) => re.test(a)), String(re));
});
