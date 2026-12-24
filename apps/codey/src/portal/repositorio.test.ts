import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { criarFilaDeRepositorios } from "./repositorio.js";

const conta = "conta-de-teste-0001";
const link = (nome: string) => ({ versao: 1, tipo: "projeto-no-github", projeto: "Nave", github: `https://github.com/aluno/${nome}` });

test("link do repositório: espera o portal, sai quando ele grava e não guarda outra coisa", async () => {
  const arquivo = join(mkdtempSync(join(tmpdir(), "repo-")), "fila.json");
  const f = criarFilaDeRepositorios(arquivo, () => {});
  for (const ruim of [{ ...link("a"), frase: "Cria" }, { ...link("a"), github: "https://x:y@github.com/a/b" }, { ...link("a"), github: "https://outro.test/a/b" }, null]) assert.equal(f.adicionar(ruim, conta), false);
  f.adicionar(link("nave"), conta);
  f.adicionar(link("nave"), conta);
  assert.equal(f.tamanho(conta), 1);
  let status = 0;
  const pedidos: unknown[] = [];
  const pedir = async (_m: string, rota: string, op?: { corpo?: unknown }) => (pedidos.push([rota, op?.corpo]), { status, dados: undefined });
  for (const [s, rodada] of [[0, "sem-resposta"], [404, "sem-resposta"], [500, "sem-resposta"], [401, "chave-recusada"], [429, "aguardar"], [409, "adiada"]] as const) {
    status = s;
    assert.equal(await criarFilaDeRepositorios(arquivo, () => {}).enviar(pedir, "k", conta), rodada, String(s));
  }
  status = 200;
  assert.equal(await f.enviar(pedir, "k", conta), "vazia");
  assert.deepEqual(pedidos.at(-1), ["/api/codey/projeto", link("nave")]);
});
