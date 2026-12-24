// Ataques da revisão B3. Cada teste daqui falhou antes da correção que ele protege.
import assert from "node:assert/strict";
import test from "node:test";
import { arquivoDoProjeto, exercicio, lerDaNuvem, lerDoCodey, limparParaNuvem, nomeProjeto } from "@funcode/contratos";

const fala = (texto) => lerDoCodey(JSON.stringify({ versao: 1, tipo: "fala", autor: "ia", texto })).ok;
const mandar = (texto) => lerDaNuvem(JSON.stringify({ versao: 1, tipo: "mandar-mensagem", projeto: "Jogo", texto })).ok;

test("caractere invisível não esconde comando do CLI, caminho nem bloco de código", () => {
  for (const cp of [0x200b, 0x200d, 0x200e, 0x2060, 0xfeff, 0xad, 0x34f, 0x61c, 0x180e, 0x2800, 0x3164, 0xfe0f, 0xe0020]) {
    const i = String.fromCodePoint(cp);
    for (const texto of [`${i}/logout`, ` ${i} ${i}!dir`]) assert.equal(mandar(texto), false, cp.toString(16));
  }
  for (const texto of ["C:\u200b\\Users\\Ana", "C\u2060:\\Users\\Ana", "`\u200b``js\nAna", "/ho\u00adme/Ana"]) {
    assert.equal(fala(texto), false, JSON.stringify(texto));
    assert.doesNotMatch(limparParaNuvem(texto), /Ana/);
  }
  assert.equal(mandar("👨‍👩‍👧 crie um placar"), true);
  assert.equal(limparParaNuvem("👨‍👩‍👧 pronto ❤️"), "👨‍👩‍👧 pronto ❤️");
});

test("texto e nome só com invisíveis contam como vazios", () => {
  assert.equal(mandar("\u200b"), false);
  assert.equal(nomeProjeto.safeParse("\u200b \u2060").success, false);
  assert.equal(limparParaNuvem("\u200b"), "");
});

test("outras formas de caminho do Windows não sobem", () => {
  for (const texto of [
    "Em \\Users\\Ana\\jogo",
    "Em ..\\..\\Users\\Ana\\jogo",
    "Em %USERPROFILE%\\Ana",
    "Em $env:APPDATA\\Ana",
    "Em $HOME/Ana",
    "Em ~\\Ana",
  ]) {
    assert.equal(fala(texto), false, texto);
    assert.doesNotMatch(limparParaNuvem(texto), /Ana/);
  }
});

test("a limpeza não deixa sobrar pedaço de caminho nem de código", () => {
  for (const texto of [
    "Está em C:\\Users\\D'Ana\\segredo\\a.js",
    "````md\n```js\nsegredo\n```\nsegredo\n````",
    '```js\nconst m = "```"\nsegredo\n```',
  ])
    assert.doesNotMatch(limparParaNuvem(texto), /Ana|segredo/, texto);
  assert.equal(limparParaNuvem("Abra 'C:\\jogo\\a.js' agora"), "Abra '[caminho no PC]' agora");
  assert.equal(limparParaNuvem("Um\n```js\na\n```\nDois\n```\nb\n```\nTrês"), "Um\n[código no PC]\nDois\n[código no PC]\nTrês");
});

test("endereço da internet e palavra com acento antes da barra passam sem mudança", () => {
  for (const texto of [
    "Abra https://loja.com/café/a/b e veja.",
    "Abra https://gitlab.com/x/-/a/b",
    "Abra https://x.com/#/home/perfil",
    "Abra https://x.com/entrar?volta=/home/",
    "irmã/o/s",
  ]) {
    assert.equal(limparParaNuvem(texto), texto);
    assert.equal(fala(texto), true, texto);
  }
  assert.equal(fala("https://x.com/C:/Users/Ana"), false);
});

test("o esquema aceita tudo o que a limpeza devolve, com qualquer corte", () => {
  const pedacos = (
    "C:\\|\\\\|\\|/|~|```|`|~~~|/home/|/a/|file://|https://|\\Users\\|%A%|$HOME|x|é|\n| |'|\"|<|:|.|[|" +
    "\u200b|\u200d|\u202e|\0|😀|\ud800|\udc00|\u2028|\ufeff|\u2800"
  ).split("|");
  let semente = 7;
  const sorteio = (n) => (semente = (semente * 48271) % 2147483647) % n;
  for (let i = 0; i < 60000; i++) {
    const texto = Array.from({ length: 1 + sorteio(12) }, () => pedacos[sorteio(pedacos.length)]).join("");
    const limpo = limparParaNuvem(texto, 1 + sorteio(40));
    if (limpo) assert.equal(fala(limpo), true, JSON.stringify([texto, limpo]));
  }
});

test("a hora do passo não carrega texto sem limite", () => {
  const passo = (feitoEm) =>
    lerDoCodey(
      JSON.stringify({
        versao: 1,
        tipo: "passo-feito",
        projeto: "Jogo",
        missao: { id: "s07-m1", versao: 1, passo: 1 },
        comGuia: true,
        feitoEm,
      }),
    ).ok;
  assert.equal(passo(new Date().toISOString()), true);
  assert.equal(passo(`2026-12-22T13:00:00.${"1".repeat(15000)}Z`), false);
});

test("nome de projeto não é pasta de cima nem tem quebra de linha disfarçada", () => {
  for (const nome of [".", "..", "a\u2028b"]) assert.equal(nomeProjeto.safeParse(nome).success, false, nome);
  assert.equal(nomeProjeto.safeParse("Meu jogo 2.0").success, true);
});

test("a prova não alcança arquivo de segredo nem dispositivo do Windows", () => {
  for (const arquivo of [
    ".git/config",
    ".GIT/config",
    ".ssh/config",
    ".aws/credentials",
    ".npmrc",
    ".netrc",
    ".git-credentials",
    ".dev.vars",
    "prod.env",
    "chaves/id_rsa",
    "id_ed25519",
    "chave.PEM",
    "privada.key",
    "CON",
    "con.txt",
    "CON .txt",
    "src/NUL",
    "COM¹",
    "LPT1.log",
  ])
    assert.equal(arquivoDoProjeto.safeParse(arquivo).success, false, arquivo);
  // O .env.exemplo é o nome ensinado na semana 10.
  for (const arquivo of [".env.exemplo", ".env.example", ".gitignore", ".github/workflows/a.yml", "contato.js", "id_rsa.pub"])
    assert.equal(arquivoDoProjeto.safeParse(arquivo).success, true, arquivo);
});

test("a lacuna tem exatamente quatro traços", () => {
  const base = { id: "s07-e1", versao: 1, enunciado: "x", explicacao: "x", dica: "x", tipo: "complete" };
  const com = (codigo) => exercicio.safeParse({ ...base, codigo, opcoes: ["a", "b"], correta: "a" }).success;
  assert.equal(com("x = ____;"), true);
  for (const codigo of ["x = _____;", "x = ______;", "____ e _____"]) assert.equal(com(codigo), false, codigo);
});
