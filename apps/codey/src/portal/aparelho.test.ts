import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { criarAparelho, type EstadoPortal } from "./aparelho.js";
import type { Pedir, Resposta } from "./http.js";
import { cofreFalso, esperar, pausa, ponteFalsa } from "./ponte-falsa.js";

async function montar(t: TestContext, cofre = cofreFalso(), pasta = mkdtempSync(join(tmpdir(), "aparelho-")), aula?: { semAula: number; aoVivo: number }) {
  const ponte = await ponteFalsa();
  const portal = {
    situacao: { status: 200, dados: { situacao: "esperando" } } as Resposta,
    parear: { status: 201, dados: { codigo: "ABCDEFGH", expiraEm: "2020-01-01T00:00:00Z" } } as Resposta,
    progresso: { status: 200, dados: { resultado: "gravado" } } as Resposta,
    aula: { status: 404, dados: undefined } as Resposta, // portal antigo, sem a missão da aula
    apagar: { status: 200, dados: { ok: true } } as Resposta,
    pedidos: [] as { rota: string; chave?: string; corpo?: any }[],
  };
  const pedir: Pedir = async (m, c, op) => {
    portal.pedidos.push({ rota: `${m} ${c}`, ...op });
    if (c === "/api/codey/aula") return portal.aula;
    if (c === "/api/codey/progresso") return portal.progresso;
    if (c === "/api/codey/passe") return { status: 200, dados: { passe: null } };
    return m === "POST" ? portal.parear : m === "GET" ? portal.situacao : portal.apagar;
  };
  const estados: EstadoPortal[] = [];
  const a = criarAparelho({ ponte: ponte.url, pedir, cofre, pasta, sessoes: new Map(), cancelarPlano: () => {}, aoMudar: (e) => estados.push(e), registrar: () => {}, tempos: { perguntar: 10, primeira: 20, maxima: 40, juntar: 5, aula } });
  t.after(async () => (a.encerrar(), await ponte.fechar()));
  const parear = async () => {
    await a.conectar("PC da sala");
    portal.situacao = { status: 200, dados: { situacao: "pareado", nome: "Ana" } };
    await esperar("ligar", () => a.estado().conexao === "ligada");
  };
  return { a, ponte, portal, cofre, pasta, estados, parear };
}
const passo = { projeto: "Nave", missao: { id: "s07-m1", versao: 1, passo: 1 }, comGuia: true, feitoEm: "2026-12-24T10:00:00.000Z" };

test("parear: só o resumo da chave vai ao portal, o código tem prazo, e a chave vai para o cofre depois do sim", async (t) => {
  const { a, ponte, portal, cofre, pasta, estados } = await montar(t);
  assert.equal(a.estado().fase, "fora");
  const antes = Date.now();
  await a.conectar("  PC\nda sala ");
  const e = a.estado();
  assert.deepEqual([e.fase, e.codigo, e.nomePc], ["codigo", "ABCDEFGH", "PC da sala"]);
  assert.ok(e.expiraEm! >= antes + 599_000 && e.expiraEm! <= Date.now() + 600_000, "o prazo conta pelo relógio do PC");
  const pedido = portal.pedidos[0];
  assert.deepEqual([pedido.chave, Object.keys(pedido.corpo)], [undefined, ["nomePc", "chaveHash"]]);
  await esperar("perguntar", () => portal.pedidos.length > 2);
  assert.equal(cofre.dados.size, 0, "sem confirmação, nada no cofre");

  portal.situacao = { status: 0, dados: undefined };
  await esperar("sem internet", () => a.estado().semInternet);
  assert.equal(a.estado().fase, "codigo");
  portal.situacao = { status: 200, dados: { situacao: "pareado", nome: "Ana" } };
  await esperar("ligar", () => a.estado().conexao === "ligada");
  assert.deepEqual([a.estado().fase, a.estado().nome, a.estado().codigo], ["dentro", "Ana", undefined]);
  const chave = cofre.dados.get("aparelho")!;
  assert.equal(createHash("sha256").update(chave).digest("hex"), pedido.corpo.chaveHash);
  assert.equal(ponte.entradas[0].chave, `Bearer ${chave}`);
  const disco = readdirSync(pasta).map((f) => readFileSync(join(pasta, f), "utf8")).join();
  assert.ok(!disco.includes("fcd_") && !JSON.stringify(estados).includes("fcd_"));
});

test("cada resposta ruim do portal vira um aviso, e dá para tentar de novo", async (t) => {
  const { a, portal, parear } = await montar(t);
  const boa = portal.parear;
  for (const [r, aviso] of [[{ status: 0, dados: undefined }, "sem-internet"], [{ status: 503, dados: {} }, "indisponivel"], [{ status: 429, dados: {} }, "muitos-pedidos"], [{ status: 201, dados: { codigo: "<b>x</b>" } }, "indisponivel"], [{ status: 409, dados: {} }, "indisponivel"]] as const) {
    portal.parear = r;
    await a.conectar();
    assert.deepEqual([a.estado().fase, a.estado().aviso], ["fora", aviso]);
  }
  portal.parear = boa;
  await parear();
  assert.equal(a.estado().aviso, undefined);
});

test("código vencido volta ao começo; cancelar no meio não deixa a resposta atrasada conectar", async (t) => {
  const { a, portal, cofre } = await montar(t);
  await a.conectar();
  portal.situacao = { status: 200, dados: { situacao: "vencido" } };
  await esperar("vencer", () => a.estado().aviso === "vencido");
  portal.situacao = { status: 200, dados: { situacao: "esperando" } };
  await a.conectar();
  a.cancelar();
  portal.situacao = { status: 200, dados: { situacao: "pareado", nome: "Ana" } };
  await pausa(60);
  assert.deepEqual([a.estado().fase, cofre.dados.size], ["fora", 0]);
});

test("cofre que não guarda: avisa, desfaz no portal e não conecta", async (t) => {
  const cofre = { ...cofreFalso(), gravar: () => { throw new Error("cofre"); } };
  const { a, portal } = await montar(t, cofre);
  await a.conectar();
  portal.situacao = { status: 200, dados: { situacao: "pareado", nome: "Ana" } };
  await esperar("aviso", () => a.estado().aviso === "cofre");
  assert.deepEqual([a.estado().fase, portal.pedidos.at(-1)!.rota], ["fora", "DELETE /api/codey/parear"]);
});

test("fechar e abrir: continua conectado; revogado no portal: apaga a chave e pede para conectar de novo", async (t) => {
  const um = await montar(t);
  await um.parear();
  um.a.encerrar();
  const { a, ponte, portal, cofre } = await montar(t, um.cofre, um.pasta);
  portal.situacao = { status: 200, dados: { situacao: "pareado", nome: "Ana" } };
  a.iniciar();
  assert.deepEqual([a.estado().fase, a.estado().nome, a.estado().nomePc], ["dentro", "Ana", "PC da sala"]);
  await esperar("ligar", () => a.estado().conexao === "ligada");
  portal.situacao = { status: 200, dados: { situacao: "revogado" } };
  ponte.ws!.close(4401);
  await esperar("revogar", () => a.estado().aviso === "revogado");
  assert.deepEqual([a.estado().fase, a.estado().conexao, a.estado().nome, cofre.dados.size], ["fora", "desligada", undefined, 0]);
  const n = ponte.entradas.length;
  await pausa(100);
  assert.equal(ponte.entradas.length, n);
});

test("portal fora do ar ou confuso não apaga a chave", async (t) => {
  const { a, ponte, portal, cofre, parear } = await montar(t);
  await parear();
  for (const r of [{ status: 0, dados: undefined }, { status: 500, dados: {} }, { status: 200, dados: { situacao: "vencido" } }, { status: 401, dados: { situacao: "revogado" } }]) {
    portal.situacao = r;
    const n = ponte.entradas.length;
    ponte.ws!.close(4401);
    await esperar("voltar", () => ponte.entradas.length > n && a.estado().conexao === "ligada");
    assert.equal(cofre.dados.size, 1);
  }
});

test("desconectar pelo PC: a chave some na hora, com ou sem internet", async (t) => {
  const { a, portal, cofre, parear } = await montar(t);
  await parear();
  await a.sair();
  assert.deepEqual([a.estado().fase, a.estado().aviso, cofre.dados.size, portal.pedidos.at(-1)!.rota], ["fora", "saiu", 0, "DELETE /api/codey/parear"]);
  await parear();
  portal.apagar = { status: 0, dados: undefined };
  await a.sair();
  assert.deepEqual([a.estado().aviso, cofre.dados.size], ["saiu-so-aqui", 0]);
});

test("passo sem conta espera no disco e sai ao conectar; suspenso, a chave e o passo ficam", async (t) => {
  const { a, portal, cofre, parear } = await montar(t);
  assert.equal(a.passoFeito(passo), true);
  assert.equal(a.estado().passos, 1);
  assert.equal(portal.pedidos.length, 0);
  await parear();
  await esperar("enviar", () => a.estado().passos === 0);
  portal.progresso = { status: 403, dados: {} };
  a.passoFeito({ ...passo, missao: { ...passo.missao, passo: 2 } });
  await esperar("tentar", () => portal.pedidos.filter((p) => p.rota.includes("progresso")).length === 2);
  await pausa(30);
  assert.deepEqual([a.estado().passos, a.estado().fase, cofre.dados.size], [1, "dentro", 1]);
});

test("PC compartilhado: o passo feito com uma conta não sobe para a próxima", async (t) => {
  const { a, portal } = await montar(t);
  const ANA = "conta-da-ana-000000";
  const BETO = "conta-do-beto-000000";
  const enviados = () => portal.pedidos.filter((p) => p.rota.includes("progresso"));
  const entrar = async (conta: string) => {
    await a.conectar("PC da sala");
    portal.situacao = { status: 200, dados: { situacao: "pareado", nome: "Alguém", conta } };
    await esperar("ligar", () => a.estado().conexao === "ligada");
  };
  const sair = async () => {
    await a.sair();
    portal.situacao = { status: 200, dados: { situacao: "esperando" } };
  };
  // Ana faz um passo com o portal fora do ar e sai.
  await entrar(ANA);
  portal.progresso = { status: 0, dados: undefined };
  a.passoFeito(passo);
  await esperar("tentar", () => enviados().length === 1);
  await sair();
  assert.equal(a.estado().passos, 1);

  portal.progresso = { status: 200, dados: { resultado: "gravado" } };
  await entrar(BETO);
  await pausa(50);
  assert.deepEqual([enviados().length, a.estado().passos], [1, 0]);
  await sair();

  await entrar(ANA);
  await esperar("enviar", () => enviados().length === 2 && a.estado().passos === 0);
});

test("conectado sem saber a conta: a marca provisória vira a conta quando o portal responde", async (t) => {
  const um = await montar(t);
  await um.parear(); // portal antigo: não manda a conta
  um.portal.progresso = { status: 0, dados: undefined };
  um.a.passoFeito(passo);
  um.a.encerrar();
  const { a, portal, pasta } = await montar(t, um.cofre, um.pasta);
  portal.situacao = { status: 200, dados: { situacao: "pareado", nome: "Ana", conta: "conta-da-ana-000000" } };
  a.iniciar();
  await esperar("enviar", () => a.estado().passos === 0 && portal.pedidos.some((p) => p.rota.includes("progresso")));
  assert.equal(JSON.parse(readFileSync(join(pasta, "portal.json"), "utf8")).conta, "conta-da-ana-000000");
});

test("passo que não saiu por falta de internet vai assim que a aula volta a responder, sem esperar a ronda", async (t) => {
  const { a, portal, parear } = await montar(t, undefined, undefined, { semAula: 10, aoVivo: 10 });
  await parear();
  portal.aula = { status: 200, dados: { versao: 1, tipo: "aula", aula: true, convite: null } };
  portal.progresso = { status: 0, dados: undefined };
  a.aula.agora();
  a.passoFeito(passo);
  await esperar("tentar", () => portal.pedidos.some((p) => p.rota === "POST /api/codey/progresso"));
  await pausa(40);
  assert.equal(a.estado().passos, 1);
  portal.progresso = { status: 200, dados: { resultado: "gravado" } };
  await esperar("esvaziar", () => a.estado().passos === 0);
  const n = portal.pedidos.filter((p) => p.rota === "POST /api/codey/progresso").length;
  await pausa(60);
  assert.equal(portal.pedidos.filter((p) => p.rota === "POST /api/codey/progresso").length, n, "com a fila vazia, nada mais é mandado");
});
