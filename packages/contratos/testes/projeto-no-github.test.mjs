import assert from "node:assert/strict";
import { test } from "node:test";
import { enderecoDoRepositorio, lerRepositorio, nomeDeRepositorio, projetoNoGithub } from "../dist/index.js";

test("só o endereço de um repositório do GitHub, por https, é aceito", () => {
  for (const e of ["https://github.com/ana/minha-pagina", "https://github.com/ana/minha-pagina.git", " https://github.com/ana/minha-pagina/ "])
    assert.equal(enderecoDoRepositorio(lerRepositorio(e)), "https://github.com/ana/minha-pagina");
  for (const e of [
    "http://github.com/a/b", "https://github.com.mal.example/a/b", "https://mal.example/github.com/a/b", "https://x@github.com/a/b", "https://a:b@github.com/a/b",
    "https://github.com:444/a/b", "https://github.com/a", "https://github.com/a/b/c", "https://github.com/a/b?x=1", "https://github.com/a/b#x", "https://github.com/a/..",
    "https://github.com/-a/b", "https://github.com/a/b c", "git@github.com:a/b.git", "ssh://git@github.com/a/b", "https://github.com/a\\b/c", "https://github.com/a/é", "", null, 1,
  ]) assert.equal(lerRepositorio(e), null, String(e));
});

test("nome do repositório: o que o GitHub aceita", () => {
  for (const n of ["minha-pagina", "a", "Jogo_2.0", "x".repeat(100)]) assert.ok(nomeDeRepositorio.safeParse(n).success, n);
  for (const n of ["", "minha página", "página", ".", "..", "a/b", "x.git", "x.wiki", "x".repeat(101)]) assert.ok(!nomeDeRepositorio.safeParse(n).success, n);
});

test("a mensagem para o portal leva só o nome do projeto e o endereço", () => {
  const m = { versao: 1, tipo: "projeto-no-github", projeto: "Minha página", github: "https://github.com/ana/minha-pagina" };
  assert.ok(projetoNoGithub.safeParse(m).success);
  for (const ruim of [{ ...m, arquivo: "x" }, { ...m, github: `${m.github}.git` }, { ...m, github: "https://mal.example/a/b" }, { ...m, projeto: "C:\\pasta" }, { ...m, versao: 2 }]) assert.ok(!projetoNoGithub.safeParse(ruim).success);
});
