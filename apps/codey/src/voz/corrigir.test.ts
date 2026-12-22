import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { corrigirNomes, criarCorretor } from "./corrigir.js";

const NOMES = ["Fuse Aprova", "Kondify", "VeloMail", "App financeiro", "fuse-control", "rapidinho-entrega", "x", "provas"];

test("nomes: o que soa como um projeto vira o nome certo, e o resto fica como está", () => {
  const casos: [string, string][] = [
    ["arruma o login do fuse à prova.", "arruma o login do Fuse Aprova."],
    ["no Fusia Prova, muda a cor", "no Fuse Aprova, muda a cor"],
    ["abre o Condifai", "abre o Kondify"],
    ["o Vello Meil parou?", "o VeloMail parou?"],
    ["olha o fuse control", "olha o fuse-control"],
    // Não mexe no que não é nome.
    ["a prova de matemática está pronta", "a prova de matemática está pronta"],
    ["usa a fonte do site", "usa a fonte do site"],
    ["confirma a entrega rapidinho", "confirma a entrega rapidinho"],
    ["troca o fuse, a prova fica para depois", "troca o fuse, a prova fica para depois"],
    ["", ""],
  ];
  for (const [dito, certo] of casos) assert.equal(corrigirNomes(dito, NOMES), certo);
});

test("fala longa passa pela IA com os nomes e as falas anteriores; curta, demora, falha ou resposta estranha não mudam nada", async () => {
  const pedidos: [string, string][] = [];
  let resposta = "Quero que a tela de login do Fuse Aprova tenha um botão azul.";
  const c = criarCorretor({ nomes: () => NOMES, pensar: () => async (s, u) => (pedidos.push([s, u]), resposta) });
  assert.equal(await c.tudo("abre o fuse à prova"), "abre o Fuse Aprova");
  assert.equal(pedidos.length, 0, "comando curto não gasta IA");
  const longa = "quero que a tela de loguim do fuse à prova tenha um botam azul";
  assert.equal(await c.tudo(longa), resposta);
  assert.match(pedidos[0][0], /Fuse Aprova/);
  assert.match(pedidos[0][1], /- abre o Fuse Aprova[\s\S]*Corrija:\nquero que a tela de loguim do Fuse Aprova/);
  resposta = "Claro! " + "Aqui está uma explicação enorme sobre botões. ".repeat(6);
  assert.equal(await c.tudo(longa), "quero que a tela de loguim do Fuse Aprova tenha um botam azul");
  const falha = criarCorretor({ nomes: () => NOMES, pensar: () => async () => Promise.reject(new Error("402")) });
  assert.match(await falha.tudo(longa), /Fuse Aprova tenha um botam/);
});

