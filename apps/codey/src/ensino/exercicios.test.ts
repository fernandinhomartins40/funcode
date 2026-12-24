import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import express from "express";
import { respostaCerta } from "../contratos/index.js";
import { carregarCatalogo } from "./conteudo.js";
import { registrarExercicios } from "./exercicios-rotas.js";
import { embaralhar, publico, responder } from "./exercicios.js";
import { levar } from "./ordem.js";

const catalogo = carregarCatalogo();
const todos = catalogo.exercicios.flatMap((s) => s.exercicios);

test("o Codey traz os exercícios reais, por semana e na ordem da trilha", () => {
  assert.equal(catalogo.exercicios.length, 12);
  assert.deepEqual(catalogo.exercicios[0].exercicios.map((e) => e.id), ["s01-e1", "s01-e2", "s01-e3", "s01-e4", "s01-e5", "s01-e6", "s01-e7", "s01-e8"]);
  assert.equal(new Set(todos.map((e) => e.tipo)).size, 4);
  for (const m of catalogo.semanas.flatMap((s) => s.missoes)) for (const id of m.exercicios) assert.ok(todos.some((e) => e.id === id), id);
});

test("o que vai para a tela não tem gabarito, dica nem explicação antes do acerto", () => {
  for (const e of todos) {
    const p = publico(e, false);
    const texto = JSON.stringify(p);
    assert.equal(p.resolvido, null);
    for (const proibido of [e.explicacao, e.dica, "linhaErrada", "correta", "itens"]) assert.ok(!texto.includes(JSON.stringify(proibido).slice(1, -1)), `${e.id}: ${proibido}`);
    if (e.tipo === "ordene") {
      assert.deepEqual([...p.opcoes].sort(), [...e.itens].sort());
      assert.notDeepEqual(p.opcoes, e.itens);
    }
    assert.deepEqual(publico(e, true).resolvido, { resposta: respostaCerta(e), explicacao: e.explicacao });
  }
});

/** A mesma conta que o portal usa, lida da fonte e não da cópia: se uma mudar sem a outra, aparece aqui. */
const contratos = fileURLToPath(new URL("../../../../packages/contratos/", import.meta.url));
const temContratos = existsSync(`${contratos}node_modules/zod`);

test("todos os exercícios reais têm o mesmo resultado no Codey e na regra do portal", { skip: temContratos ? false : "contratos sem instalar (pnpm install na raiz)" }, async () => {
  const fonte = await import(pathToFileURL(`${contratos}src/correcao.ts`).href);
  let conferidas = 0;
  for (const e of todos) {
    const respostas: unknown[] = e.tipo === "caca-ao-erro" ? e.codigo.split("\n").map((_, i) => i + 1) : e.tipo === "ordene" ? [e.itens, [...e.itens].reverse(), publico(e, false).opcoes] : e.opcoes;
    for (const r of [...respostas, null, "torta", 0, []]) {
      const portal = fonte.conferirResposta(e, r);
      const codey = responder(e, r);
      assert.equal(codey?.acertou ?? null, portal?.correta ?? null, `${e.id}: ${JSON.stringify(r)}`);
      conferidas++;
    }
  }
  assert.ok(conferidas > 40);
});

test("embaralhar mantém os itens, repete o mesmo resultado e nunca entrega a resposta", () => {
  const itens = ["a", "b", "c"];
  for (let i = 0; i < 200; i++) {
    const saida = embaralhar(itens, `ex-${i}`);
    assert.deepEqual([...saida].sort(), itens);
    assert.notDeepEqual(saida, itens);
    assert.deepEqual(embaralhar(itens, `ex-${i}`), saida);
  }
});

test("levar muda um item de lugar sem sair da lista", () => {
  assert.deepEqual(levar([1, 2, 3], 1, 0), [2, 1, 3]);
  assert.deepEqual(levar([1, 2, 3], 0, 2), [2, 3, 1]);
  const l = [1, 2, 3];
  for (const [de, para] of [[0, -1], [2, 3], [1, 1], [5, 0]]) assert.equal(levar(l, de, para), l);
});

test("rotas: erro dá a dica e deixa tentar de novo, acerto é guardado, e nada entra torto", async (t) => {
  const guardados: unknown[] = [];
  const feitos = new Set<string>();
  const app = express();
  app.use(express.json());
  registrarExercicios(app, {
    semanas: catalogo.exercicios,
    conta: { resolvidos: () => feitos, acertou: (id, versao, resposta) => (guardados.push([id, versao, resposta]), void feitos.add(`${id}@${versao}`)), puxar: async () => {} },
  });
  const servidor = app.listen(0, "127.0.0.1");
  t.after(() => void servidor.close());
  await new Promise((r) => servidor.once("listening", r));
  const base = `http://127.0.0.1:${(servidor.address() as { port: number }).port}/api/exercicios`;
  const mandar = async (corpo: unknown) => {
    const r = await fetch(`${base}/responder`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    return [r.status, await r.json()] as const;
  };
  const e = todos[0];
  assert.ok(e.tipo === "preveja-o-resultado");
  const errada = e.opcoes.find((o) => o !== e.correta)!;
  for (let i = 0; i < 3; i++) assert.deepEqual(await mandar({ id: e.id, versao: e.versao, resposta: errada }), [200, { acertou: false, dica: e.dica }]);
  assert.equal(guardados.length, 0);
  assert.deepEqual(await mandar({ id: e.id, versao: e.versao, resposta: e.correta }), [200, { acertou: true, explicacao: e.explicacao }]);
  assert.deepEqual(guardados, [[e.id, e.versao, e.correta]]);
  for (const [corpo, status] of [[{ id: "s09-e1", versao: 1, resposta: 1 }, 404], [{ id: e.id, versao: 2, resposta: e.correta }, 409], [{ id: e.id, versao: 1, resposta: 7 }, 400], [{ id: e.id, versao: 1, acertou: true }, 400]] as const) assert.equal((await mandar(corpo))[0], status);
  const lista = await (await fetch(base)).json();
  assert.equal(lista.semanas[0].exercicios[0].resolvido.explicacao, e.explicacao);
  assert.equal(lista.semanas[0].exercicios[1].resolvido, null);
});
