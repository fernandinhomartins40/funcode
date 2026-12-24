import assert from "node:assert/strict";
import { test } from "node:test";
import { enderecoPublicado, projetoPublicado } from "../dist/index.js";

test("só o endereço de um site do Pages, por https e sem nada a mais", () => {
  for (const e of ["https://minha-pagina.pages.dev", "https://a.pages.dev", "https://nave-3xk.pages.dev"]) assert.ok(enderecoPublicado.safeParse(e).success, e);
  for (const e of [
    "http://a.pages.dev", "https://a.pages.dev/", "https://a.pages.dev/x", "https://a.b.pages.dev", "https://pages.dev", "https://-a.pages.dev", "https://a-.pages.dev", "https://A.pages.dev",
    "https://a.pages.dev.mal.example", "https://a.pages.dev:444", "https://x@a.pages.dev", "https://a.pages.dev?x", "https://mal.example/a.pages.dev", "https://a.pages.dev\n", "javascript:alert(1)", "", null, 1,
  ]) assert.ok(!enderecoPublicado.safeParse(e).success, String(e));
});

test("a mensagem leva só o nome do projeto e o endereço, ou nulo quando sai do ar", () => {
  const m = { versao: 1, tipo: "projeto-publicado", projeto: "Minha página", endereco: "https://minha-pagina.pages.dev" };
  assert.ok(projetoPublicado.safeParse(m).success);
  assert.ok(projetoPublicado.safeParse({ ...m, endereco: null }).success);
  for (const ruim of [{ ...m, arquivos: [] }, { ...m, endereco: undefined }, { ...m, endereco: "https://mal.example" }, { ...m, projeto: "C:\\pasta" }, { ...m, versao: 2 }]) assert.ok(!projetoPublicado.safeParse(ruim).success);
});
