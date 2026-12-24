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
    ["npm install", "npm install"],
    ["npm install -D vite @types/node@^24", "npm install -D vite @types/node@^24"],
    ["npm run build && npm test", "npm run build && npm test"],
    ["git add -A && git commit -m \"Nave mais rápida, senha: 12345678\"", "git add -A && git commit -m (mensagem)"],
    [`cd "${pasta}" && npm run dev`, "npm run dev"],
    [`"C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -Command 'npm run build'`, "npm run build"],
    ["node src/jogo.js", "node src/jogo.js"],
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

test("situação: nome sem jeito de caminho, estado da lista e nenhuma missão de exemplo", () => {
  assert.equal(nomeParaNuvem("C:\\Users\\ana\\Jogo: fase 1?"), "C Users ana Jogo fase 1");
  for (const ruim of ["", "...", "???", "\u202e"]) assert.equal(nomeParaNuvem(ruim), "Projeto");
  const r = { nome: "Nave", status: "em_espera", pasta: "C:\\x" } as ProjetoResumo;
  assert.deepEqual(situacaoDe(r), { versao: 1, tipo: "situacao", projeto: "Nave", missao: null, ia: "pausada" });
  assert.deepEqual(situacaoDe(undefined), { versao: 1, tipo: "situacao", projeto: null, missao: null, ia: "pronta" });
});

test("ao fio só vai a lista fechada", () => {
  for (const x of [{ versao: 1, tipo: "arquivo", conteudo: "x" }, { ...situacaoDe(undefined), pasta: "C:\\x" }, { versao: 1, tipo: "fala", autor: "ia", texto: "veja C:\\Users\\ana\\x" }]) assert.equal(paraOFio(x as never), undefined);
});
writeFileSync(join(pasta, "index.html"), "");
