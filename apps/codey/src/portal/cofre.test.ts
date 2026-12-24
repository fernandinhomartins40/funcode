import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { cofreDoWindows, SERVICO, servicoDoCofre } from "./cofre.js";
import { enderecos } from "./enderecos.js";

test("o nome no cofre é do Fun Code, e o de teste não alcança outro serviço", () => {
  assert.equal(servicoDoCofre({}), SERVICO);
  for (const ruim of ["codefuse", "codey", "funcode-codey", "funcode-teste-", "funcode-teste-../x"]) assert.equal(servicoDoCofre({ CODEY_TESTE_COFRE: ruim }), SERVICO);
  assert.equal(servicoDoCofre({ CODEY_TESTE_COFRE: "funcode-teste-a1" }), "funcode-teste-a1");
});

test("cofre do Windows: grava, lê, troca e apaga, com um nome só deste teste", { skip: process.platform !== "win32" }, () => {
  const cofre = cofreDoWindows(`funcode-teste-${randomBytes(6).toString("hex")}`);
  try {
    assert.equal(cofre.ler("aparelho"), undefined);
    cofre.gravar("aparelho", "um");
    cofre.gravar("passe", "p".repeat(400));
    cofre.gravar("aparelho", "dois");
    assert.deepEqual([cofre.ler("aparelho"), cofre.ler("passe")?.length], ["dois", 400]);
  } finally {
    cofre.apagar("aparelho");
    cofre.apagar("passe");
  }
  assert.equal(cofre.ler("aparelho"), undefined);
});

test("os endereços são fixos: a troca só aceita este computador", () => {
  const real = enderecos({});
  assert.deepEqual([real.portal, real.ponte], ["https://app.funcode.com.br", "wss://ponte.funcode.com.br"]);
  for (const [p, w] of [["http://mal.exemplo", "ws://mal.exemplo"], ["https://127.0.0.1.mal.exemplo", "ws://127.0.0.1:1"], ["http://127.0.0.1:1", "wss://mal.exemplo"], ["http://127.0.0.1@mal.exemplo", "ws://127.0.0.1@mal.exemplo"], ["http://127.0.0.1:1", ""]]) assert.deepEqual(enderecos({ CODEY_TESTE_PORTAL: p, CODEY_TESTE_PONTE: w }), real);
  assert.deepEqual(enderecos({ CODEY_TESTE_PORTAL: "http://127.0.0.1:81/x", CODEY_TESTE_PONTE: "ws://127.0.0.1:82" }), { portal: "http://127.0.0.1:81", ponte: "ws://127.0.0.1:82", deTeste: true });
});
