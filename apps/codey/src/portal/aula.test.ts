import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { criarAula } from "./aula.js";
import type { Pedir, Resposta } from "./http.js";
import { esperar, pausa } from "./ponte-falsa.js";

const ID = "cm0abcdefghijkl";
const aula = (convite: object | null, naAula = true): Resposta => ({ status: 200, dados: { versao: 1, tipo: "aula", aula: naAula, convite } });
const convite = (mais: object = {}) => ({ id: ID, missao: { id: "s01-m1", versao: 1 }, resposta: null, ajuda: null, ...mais });
const FORA: Resposta = { status: 0, dados: undefined };

function montar(t: TestContext, ritmo = { aoVivo: 15, semAula: 15, semResposta: 15, parado: 15 }) {
  const x = {
    chave: "fcd_a" as string | undefined,
    get: aula(null) as Resposta | (() => Promise<Resposta>),
    post: aula(null) as Resposta | (() => Promise<Resposta>),
    pedidos: [] as { rota: string; chave?: string; corpo?: any }[],
    recusada: 0,
    enviados: () => x.pedidos.filter((p) => p.rota.startsWith("POST")).map((p) => p.corpo),
  };
  const pedir: Pedir = async (m, c, op) => {
    x.pedidos.push({ rota: `${m} ${c}`, ...op });
    const r = m === "GET" ? x.get : x.post;
    return typeof r === "function" ? r() : r;
  };
  const a = criarAula({ pedir, chave: () => x.chave, titulo: (id) => (id === "s01-m1" ? "Sua página" : undefined), aoMudar: () => {}, chaveRecusada: () => void x.recusada++, respondeu: () => {}, ritmo });
  t.after(() => a.desligar());
  return { a, x };
}

test("o convite aparece com o título deste Codey, nada é respondido sozinho, e some quando o professor fecha", async (t) => {
  const { a, x } = montar(t);
  a.ligar();
  await esperar("perguntar", () => x.pedidos.length > 1);
  assert.equal(a.estado(), undefined);
  x.get = aula(convite());
  await esperar("convite", () => a.estado()?.convite);
  assert.deepEqual(a.estado(), { convite: { id: ID, missao: { id: "s01-m1", versao: 1, titulo: "Sua página" } }, missao: { id: "s01-m1", ajuda: null } });
  await pausa(60);
  assert.deepEqual(x.enviados(), [], "sem clique, nada sai");
  assert.ok(x.pedidos.every((p) => p.rota === "GET /api/codey/aula" && p.chave === "fcd_a"));
  x.get = aula(null);
  await esperar("retirar", () => !a.estado());
});

test("começar só vale com o sim do portal; aula encerrada retira o convite e diz", async (t) => {
  const { a, x } = montar(t);
  x.get = aula(convite());
  a.ligar();
  await esperar("convite", () => a.estado()?.convite);
  x.post = FORA;
  assert.deepEqual(await a.comecar(ID), { ok: false, motivo: "sem-internet" });
  assert.ok(a.estado()?.convite && a.estado()?.semInternet, "sem internet o convite continua");
  x.post = { status: 404, dados: { erro: "x" } };
  x.get = aula(null);
  assert.deepEqual(await a.comecar(ID), { ok: false, motivo: "fechou" });
  assert.equal(a.estado(), undefined);
  x.get = aula(convite());
  await esperar("abrir de novo", () => a.estado()?.convite);
  x.post = x.get = aula(convite({ resposta: "comecou" }));
  assert.deepEqual(await a.comecar(ID), { ok: true });
  assert.deepEqual(a.estado(), { missao: { id: "s01-m1", ajuda: null } });
  assert.deepEqual(x.enviados().at(-1), { versao: 1, tipo: "resposta-ao-convite", convite: ID, resposta: "comecou" });
});

test("agora não sai da tela na hora e chega ao professor quando a internet volta", async (t) => {
  const { a, x } = montar(t);
  x.get = aula(convite());
  a.ligar();
  await esperar("convite", () => a.estado()?.convite);
  x.post = FORA;
  x.get = FORA;
  a.recusar(ID);
  assert.equal(a.estado()?.convite, undefined);
  await pausa(50);
  assert.equal(x.enviados().length, 1);
  x.get = aula(convite());
  x.post = async () => (x.get = aula(convite({ resposta: "recusou" })));
  await esperar("mandar de novo", () => x.enviados().length === 2);
  await pausa(60);
  assert.deepEqual([x.enviados().length, x.enviados()[1].resposta, a.estado()?.convite], [2, "recusou", undefined]);
});

test("missão que este Codey não tem: avisa sem título, e fechar o aviso não conta como recusa", async (t) => {
  const { a, x } = montar(t);
  x.get = aula(convite({ missao: { id: "s09-m1", versao: 1 } }));
  a.ligar();
  await esperar("convite", () => a.estado()?.convite);
  assert.equal(a.estado()!.convite!.missao.titulo, undefined);
  a.dispensar(ID);
  await pausa(50);
  assert.deepEqual([a.estado()?.convite, x.enviados()], [undefined, []]);
});

test("ajuda: vai só o passo, sem internet não fica guardada, e o atendido volta", async (t) => {
  const { a, x } = montar(t);
  assert.deepEqual(await a.pedirAjuda(1), { ok: false, motivo: "fechou" }, "sem missão da aula não há a quem pedir");
  x.get = aula(convite({ resposta: "comecou" }));
  a.ligar();
  await esperar("missão", () => a.estado());
  x.post = FORA;
  assert.deepEqual(await a.pedirAjuda(2), { ok: false, motivo: "sem-internet" });
  await pausa(60);
  assert.equal(x.enviados().length, 1, "não insiste sozinho");
  x.post = x.get = aula(convite({ resposta: "comecou", ajuda: { passo: 2, situacao: "aberta" } }));
  assert.deepEqual(await a.pedirAjuda(2), { ok: true });
  assert.deepEqual(x.enviados().at(-1), { versao: 1, tipo: "pedir-ajuda", convite: ID, passo: 2 });
  assert.deepEqual(a.estado()?.missao?.ajuda, { passo: 2, situacao: "aberta" });
  x.get = aula(convite({ resposta: "comecou", ajuda: { passo: 2, situacao: "atendida" } }));
  await esperar("atendido", () => a.estado()?.missao?.ajuda?.situacao === "atendida");
  x.post = x.get = aula(convite({ resposta: "comecou" }));
  assert.deepEqual(await a.cancelarAjuda(), { ok: true });
  assert.equal(a.estado()?.missao?.ajuda, null);
});

test("resposta de outra conta ou de antes do clique não vale", async (t) => {
  const { a, x } = montar(t, { aoVivo: 60_000, semAula: 60_000, semResposta: 60_000, parado: 60_000 });
  let soltar!: (r: Resposta) => void;
  x.get = () => new Promise((ok) => (soltar = ok));
  a.ligar();
  a.desligar(); // desconectou com a pergunta no ar
  x.chave = "fcd_b";
  const velha = soltar;
  a.ligar();
  velha(aula(convite()));
  await pausa(20);
  assert.equal(a.estado(), undefined);
  soltar(aula(convite()));
  await esperar("convite da conta de agora", () => a.estado()?.convite);
  a.agora();
  x.post = aula(convite({ resposta: "comecou" }));
  await a.comecar(ID);
  soltar(aula(convite())); // a pergunta tinha saído antes do clique
  await pausa(20);
  assert.equal(a.estado()?.convite, undefined);
});

test("portal antigo, conta suspensa, resposta estranha e chave recusada: nenhum convite e nenhuma insistência", async (t) => {
  for (const r of [{ status: 404, dados: undefined }, { status: 403, dados: {} }, { status: 401, dados: {} }, { status: 200, dados: { ...(aula(convite()).dados as object), comando: "x" } }] as Resposta[]) {
    const { a, x } = montar(t, { aoVivo: 10, semAula: 10, semResposta: 10, parado: 60_000 });
    x.get = r;
    a.ligar();
    await pausa(60);
    assert.deepEqual([a.estado(), x.pedidos.length, x.recusada], [undefined, 1, r.status === 401 ? 1 : 0], String(r.status));
    a.desligar();
  }
});
