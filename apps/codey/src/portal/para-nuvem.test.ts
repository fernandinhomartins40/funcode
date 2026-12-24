import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mensagemDoCodey } from "../contratos/index.js";
import type { EntradaLinha, ProjetoResumo } from "../tipos.js";
import { paraOFio } from "./conexao.js";
import { falaDe, nomeParaNuvem, pedidoDe, situacaoDe } from "./para-nuvem.js";

const base = mkdtempSync(join(tmpdir(), "para-nuvem-"));
const pasta = join(base, "Projeto da Ana");
const fora = join(base, "fora");
for (const p of [pasta, fora, join(pasta, "src"), join(pasta, ".git")]) mkdirSync(p, { recursive: true });
writeFileSync(join(pasta, ".git", "HEAD"), "ref: refs/heads/main");
writeFileSync(join(pasta, "package.json"), JSON.stringify({ scripts: { build: "vite build", test: "vitest", dev: "vite" } }));
symlinkSync(fora, join(pasta, "atalho"), "junction");
const ID = "3f0e8a52-6d1c-4b7a-9c55-0a1b2c3d4e5f";
const pedir = (ferramenta: string, resumo: string) => {
  const r = pedidoDe({ id: ID, ferramenta, resumo }, pasta);
  assert.ok(mensagemDoCodey.safeParse(r.mensagem).success, `fora do contrato: ${JSON.stringify(r.mensagem)}`);
  return { texto: r.mensagem.resumo, acao: r.mensagem.acao, deLonge: r.deLonge };
};

test("arquivo do projeto: vai só o nome; pasta, conteúdo e caminho pessoal ficam", () => {
  assert.deepEqual(pedir("Write", join(pasta, "src", "jogo.js")), { texto: "Mudar o arquivo jogo.js.", acao: "mudar-arquivo", deLonge: true });
  assert.equal(pedir("apply_patch", "index.html\nestilo.css").texto, "Mudar os arquivos index.html, estilo.css.");
  assert.deepEqual([pedir("apply_patch", "a.js\nb.js\nc.js\nd.js").deLonge, pedir("apply_patch", "Alterar arquivos: tudo").deLonge], [false, false]);
});

test("fora do projeto, por atalho, configuração ou nome estranho: não diz qual é e só autoriza no PC", () => {
  for (const alvo of ["C:\\Users\\ana.souza\\Documents\\senhas.txt", "..\\outro\\x.js", ".env", ".git\\config", "src\\.claude\\settings.json", "node_modules\\x\\index.js", "atalho\\x.js", "\\\\servidor\\pasta\\x.js", `Imagem pedida: C:\\Users\\ana.souza\\x.png`, "x.js:oculto", ""]) {
    const r = pedir("Edit", alvo);
    assert.equal(r.deLonge, false, alvo);
    assert.doesNotMatch(r.texto, /ana|senhas|\.env|servidor|settings|config\b|oculto|[\\/]/, alvo);
    assert.match(r.texto, /veja no computador/);
  }
});

test("comando conhecido aparece inteiro, sozinho ou dentro do terminal do Codex", () => {
  for (const [cmd, texto] of [
    ["npm install", "npm install. Isso baixa e roda código da internet."],
    ["npm install -D vite @types/node@^24", "npm install -D vite @types/node@^24. Isso baixa e roda código da internet."],
    ["npm run build && npm test", "npm run build (vite build) && npm test (vitest). Isso roda o código do projeto."],
    ["git add -A && git commit -m \"Nave mais rápida, senha: 12345678\"", "git add -A && git commit -m (mensagem)"],
    [`cd "${pasta}" && npm run dev`, "npm run dev (vite). Isso roda o código do projeto."],
    [`"C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -Command 'npm run build'`, "npm run build (vite build). Isso roda o código do projeto."],
    ["node src/jogo.js", "node src/jogo.js. Isso roda o código do projeto."],
  ]) assert.deepEqual(pedir("Bash", cmd), { texto: `Rodar: ${texto}`, acao: "rodar-comando", deLonge: true }, cmd);
});

test("comando com valor solto, segredo, conteúdo ou caminho: vai só o programa e não se autoriza de longe", () => {
  const SEGREDO = "Xk29fjQpLm77";
  for (const cmd of [
    `curl -H "Authorization: ${SEGREDO}" https://exemplo.com`,
    `mysql -u root -p${SEGREDO}`,
    `cat > config.js <<EOF\nconst chave = "${SEGREDO}"\nEOF`,
    `set CHAVE=${SEGREDO}&& npm run build`,
    `npm run deploy -- --token ${SEGREDO}`,
    `npm config set _authToken ${SEGREDO}`,
    `echo ${SEGREDO} | gh auth login --with-token`,
    `type "C:\\Users\\ana.souza\\${SEGREDO}.txt"`,
    `cd "C:\\Users\\ana.souza" && npm install`,
    `node ../${SEGREDO}.js`,
    `node .env.js`,
    `git commit -m "$(cat .env ${SEGREDO})"`,
    `git push https://ana:${SEGREDO}@github.com/a/b`,
    `powershell -EncodedCommand ${SEGREDO}`,
    `npm test & ${SEGREDO}`,
    `rm -rf ${SEGREDO}`,
    "comando que o Codex não informou",
    "",
  ]) {
    const r = pedir("shell", cmd);
    assert.equal(r.deLonge, false, cmd);
    assert.doesNotMatch(r.texto, new RegExp(`${SEGREDO}|ana|http|\\.env|[\\\\/]`), cmd);
  }
  assert.equal(pedir("Bash", "curl https://x.com/a").texto, "Rodar um comando com curl. Para autorizar, veja no computador.");
});

test("ler arquivo, internet e ferramenta de terceiros: frase fixa, só no PC", () => {
  for (const [f, resumo] of [["Read", "C:\\Users\\ana\\.ssh\\id_rsa"], ["WebFetch", "https://x.com/?chave=abc"], ["WebSearch", "cpf da ana"], ["mcp__banco__gravar", '{"conteudo":"segredo"}'], ["```C:\\x", "z"]]) {
    const r = pedir(f, resumo);
    assert.deepEqual([r.deLonge, r.acao], [false, "outra"]);
    assert.doesNotMatch(r.texto, /ana|ssh|chave|cpf|segredo|banco|x\.com/);
  }
});

const linha = (x: Partial<EntradaLinha>): EntradaLinha => ({ n: 1, quando: 1, agente: "claude", detalhe: false, tipo: "claude", autor: "claude", texto: "Oi", ...x });

test("fala: só aluno e IA, sem ferramenta, sistema, coordenador, código, caminho ou segredo", () => {
  assert.deepEqual(falaDe(linha({})), { versao: 1, tipo: "fala", autor: "ia", texto: "Oi" });
  assert.equal(falaDe(linha({ tipo: "voce", autor: "voce" }))?.autor, "aluno");
  for (const x of [{ tipo: "ferramenta", texto: "Read .env" }, { tipo: "sistema", autor: "sistema" }, { tipo: "voce", autor: "coordenador" }, { tipo: "claude", autor: "coordenador" }, { texto: "\u200b" }] as Partial<EntradaLinha>[]) assert.equal(falaDe(linha(x)), undefined);
  const t = falaDe(linha({ texto: `Mudei C:\\Users\\ana.souza\\jogo\\a.js\n\`\`\`js\nconst senha = "abc"\n\`\`\`\nAPI_KEY=abcdefgh123 e fcd_${"a".repeat(43)}\n-----BEGIN PRIVATE KEY-----\nMIIabc\n-----END PRIVATE KEY-----` }))!.texto;
  assert.doesNotMatch(t, /ana\.souza|const senha|abcdefgh123|aaaa|MIIabc/);
  assert.match(t, /\[caminho no PC\][\s\S]*\[código no PC\]/);
  const longa = falaDe(linha({ texto: "palavra ".repeat(1500) }))!;
  assert.ok(longa.texto.length <= 2000 && longa.texto.endsWith("[continua no computador]"));
  assert.ok(paraOFio(longa));
});

test("conversa: código solto, segredo conhecido, caminho codificado e usuário do Windows não saem", () => {
  const sai = (texto: string) => falaDe(linha({ texto }))?.texto ?? "";
  const maiuscula = "Ab1".repeat(12);
  for (const segredo of [
    `github_pat_${maiuscula}`, `npm_${maiuscula}`, `glpat-${maiuscula}`, `cfut_${maiuscula}`, `sk_live_${maiuscula}`, `AKIA${"ABCD".repeat(4)}`,
    `eyJ${maiuscula}.${maiuscula}.${maiuscula}`, "postgres://ana:trocada9@banco:5432/x", `a chave é ${maiuscula}, guarde`, `${"0a1b".repeat(16)}`,
    "MINHA_SENHA=abc123", "URL_DO_BANCO = segredinho",
  ]) assert.doesNotMatch(sai(`Achei: \n${segredo}\nfim`), /Ab1Ab1|ABCDABCD|trocada9|0a1b0a1b|abc123|segredinho/, segredo);
  assert.match(sai('Ficou assim:\nconst x = 1;\nfunction andar() {\n  nave.x += 1;\n}\nPronto.'), /^Ficou assim:\n\[código no PC\]\nPronto\.$/);
  assert.match(sai("<div>\n  <p>oi</p>\n</div>"), /^\[código no PC\]$/);
  for (const c of ["C%3A%5CUsers%5Cana.souza%5Cx.js", "file%3A%2F%2F%2FC%3A%2FUsers%2Fana.souza", "//servidor/ana.souza/x"]) assert.doesNotMatch(sai(`em ${c} fim`), /ana\.souza/, c);
  const antes = process.env.USERNAME;
  process.env.USERNAME = "ana.souza9";
  assert.equal(sai("Oi, ana.souza9. Tudo certo"), "Oi, [usuário do PC]. Tudo certo");
  process.env.USERNAME = "jogo"; // palavra comum: esconder estragaria a conversa
  assert.equal(sai("O jogo abriu"), "O jogo abriu");
  if (antes === undefined) delete process.env.USERNAME;
  else process.env.USERNAME = antes;
  // Conversa comum passa inteira.
  for (const x of ["Mudei a cor da nave (agora azul);\nfalta o som.", "Veja https://exemplo.com/guia/passo-1 // depois me conte", "Passos:\n1. Abra o jogo\n2. Aperte espaço", "Use a função andar() e me diga.", "Pontos = 10 e vidas = 3"]) assert.equal(sai(x), x);
});

test("situação: nome sem jeito de caminho, estado da lista e nenhuma missão de exemplo", () => {
  assert.equal(nomeParaNuvem("C:\\Users\\ana\\Jogo: fase 1?"), "C Users ana Jogo fase 1");
  for (const ruim of ["", "...", "???", "\u202e"]) assert.equal(nomeParaNuvem(ruim), "Projeto");
  const r = { nome: "Nave", status: "em_espera", pasta: "C:\\x" } as ProjetoResumo;
  assert.deepEqual(situacaoDe(r), { versao: 1, tipo: "situacao", projeto: "Nave", missao: null, ia: "pausada" });
  const missao = { id: "s01-m1", versao: 1, passo: 2 };
  assert.deepEqual(situacaoDe(r, missao).missao, missao);
  assert.ok(mensagemDoCodey.safeParse(situacaoDe(r, missao)).success);
  assert.equal(situacaoDe(undefined, missao).missao, null, "sem projeto na tela não há missão");
  assert.deepEqual(situacaoDe(undefined), { versao: 1, tipo: "situacao", projeto: null, missao: null, ia: "pronta" });
});

test("ao fio só vai a lista fechada", () => {
  for (const x of [{ versao: 1, tipo: "arquivo", conteudo: "x" }, { ...situacaoDe(undefined), pasta: "C:\\x" }, { versao: 1, tipo: "fala", autor: "ia", texto: "veja C:\\Users\\ana\\x" }]) assert.equal(paraOFio(x as never), undefined);
});
writeFileSync(join(pasta, "index.html"), "");
