// O portal invadido ou trocado por outro: qualquer resposta HTTP. O Codey não quebra, não leva a chave a outro
// endereço, não abre nada e não troca o que tem por lixo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { criarAparelho } from "./aparelho.js";
import { criarPedir } from "./http.js";
import { cofreFalso, esperar, ponteFalsa } from "./ponte-falsa.js";

const CHAVE = `fcd_${"h".repeat(43)}`;
const json = (dados: unknown, status = 200) => (r: ServerResponse) => void r.writeHead(status, { "Content-Type": "application/json" }).end(typeof dados === "string" ? dados : JSON.stringify(dados));
const fundo = `${'{"situacao":'.repeat(5000)}1${"}".repeat(5000)}`;

test("portal hostil: nenhuma resposta derruba o Codey, muda a chave ou grava lixo", async (t) => {
  const ponte = await ponteFalsa();
  let responder: (r: ServerResponse) => void = json({});
  let pedidos = 0;
  let desviados = 0;
  const fora = createServer((_q, r) => (desviados++, r.end("{}"))).listen(0, "127.0.0.1");
  const portal = createServer((_q, r) => (pedidos++, responder(r))).listen(0, "127.0.0.1");
  await Promise.all([fora, portal].map((s) => s.listening || new Promise((ok) => s.once("listening", ok))));
  const url = (s: typeof fora) => `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  const pasta = mkdtempSync(join(tmpdir(), "hostil-"));
  const cofre = cofreFalso();
  cofre.gravar("aparelho", CHAVE);
  const pedir = criarPedir(url(portal), 500);
  const criar = () => criarAparelho({ ponte: ponte.url, pedir, cofre, pasta, sessoes: new Map(), cancelarPlano: () => {}, aoMudar: () => {}, registrar: () => {}, tempos: { perguntar: 5, primeira: 20, maxima: 40, juntar: 5 } });
  t.after(async () => {
    for (const s of [fora, portal]) s.closeAllConnections(), s.close();
    await ponte.fechar();
  });

  const respostas: [string, (r: ServerResponse) => void][] = [
    ["vazia", (r) => void r.end()],
    ["cortada", (r) => (r.writeHead(200, { "Content-Length": "500" }), r.write("{"), void setTimeout(() => r.destroy(), 5))],
    ["fechada", (r) => void r.destroy()],
    ["muda", () => {}],
    ["gigante", (r) => (r.writeHead(200), void r.end(`{"situacao":"revogado","x":"${"a".repeat(5_000_000)}"}`))],
    ["funda", json(fundo)],
    ["lista", json([])],
    ["nulo", json("null")],
    ["número", json("7")],
    ["tipos trocados", json({ situacao: ["revogado"], nome: { toString: 1 }, conta: 9, passe: { x: 1 }, agora: "ontem", codigo: 12345678 })],
    ["protótipo", json('{"__proto__":{"situacao":"revogado"},"constructor":{"prototype":{"fase":"fora"}},"passe":"a.b.c","agora":1e400}')],
    ["nome e conta estranhos", json({ situacao: "pareado", nome: `<img src=x onerror=1>\u202e${"n".repeat(5000)}`, conta: "../../etc" })],
    ["revogado com erro", json({ situacao: "revogado" }, 500)],
    ...[301, 302, 303, 307, 308].map((s): [string, (r: ServerResponse) => void] => [`desvio ${s}`, (r) => void r.writeHead(s, { Location: `${url(fora)}/x` }).end()]),
  ];
  for (const [nome, r] of respostas) {
    responder = r;
    const antes = pedidos;
    const a = criar();
    a.iniciar();
    await esperar(nome, () => pedidos >= antes + 2 && a.estado().conexao === "ligada");
    a.passoFeito({ projeto: "Nave", missao: { id: "s07-m1", versao: 1, passo: 1 }, comGuia: true, feitoEm: "2026-12-24T10:00:00.000Z" });
    await esperar(`${nome}: passo`, () => pedidos >= antes + 3);
    assert.deepEqual([a.estado().fase, a.estado().acessoAte, a.estado().missao, cofre.dados.get("aparelho")], ["dentro", undefined, undefined, CHAVE], nome);
    assert.ok((a.estado().nome ?? "").length <= 40 && !/\p{C}/u.test(a.estado().nome ?? ""), nome);
    a.encerrar();
  }
  // O mesmo na hora de parear: nada vira conexão sem um "pareado" de verdade.
  cofre.dados.clear();
  for (const [nome, r] of respostas) {
    responder = r;
    const a = criar();
    await a.conectar("PC");
    assert.deepEqual([a.estado().fase, a.estado().codigo, cofre.dados.size], ["fora", undefined, 0], nome);
    a.encerrar();
  }
  assert.equal(desviados, 0, "a chave só vai ao endereço fixo");
  assert.equal(({} as Record<string, unknown>).situacao, undefined);
  for (const f of readdirSync(pasta)) {
    assert.ok(statSync(join(pasta, f)).size < 5_000, f);
    assert.ok(!readFileSync(join(pasta, f), "utf8").includes(CHAVE), f);
  }
});

test("ponte hostil: mensagens de todo tipo e fechamentos em sequência não derrubam nem fazem insistir sem espera", async (t) => {
  const ponte = await ponteFalsa();
  const cofre = cofreFalso();
  cofre.gravar("aparelho", CHAVE);
  const log: string[] = [];
  const a = criarAparelho({
    ponte: ponte.url, cofre, pasta: mkdtempSync(join(tmpdir(), "hostil-")), sessoes: new Map(), cancelarPlano: () => {}, aoMudar: () => {}, registrar: (x) => log.push(x),
    pedir: async () => ({ status: 0, dados: undefined }), tempos: { primeira: 10, maxima: 20, juntar: 5, pausa: 10, suspensa: 10 },
  });
  t.after(async () => (a.encerrar(), await ponte.fechar()));
  a.iniciar();
  const ruins = [fundo, `[${"[".repeat(3000)}`, "1e999", '{"versao":1,"tipo":"parar","projeto":{"toString":null}}', '{"versao":1,"tipo":"abrir-missao","missao":{"id":"s07-m1","versao":1e308}}', '{"versao":1,"tipo":"__proto__"}', '{"__proto__":{"versao":1,"tipo":"parar"}}', `{"versao":1,"tipo":"mandar-mensagem","projeto":"Nave","texto":"${"a".repeat(4001)}"}`, `x${"y".repeat(70_000)}`];
  for (const [i, codigo] of [1000, 1001, 1008, 1009, 1011, 4400, 4401, 4403, 4409, 4429, 4999].entries()) {
    await esperar(`entrada ${i + 1}`, () => ponte.entradas.length > i && a.estado().conexao === "ligada");
    for (const r of ruins) ponte.ws!.send(r);
    ponte.ws!.close(codigo, "<b>motivo</b>");
    await esperar(`queda ${i + 1}`, () => a.estado().conexao !== "ligada" || ponte.entradas.length > i + 1);
  }
  await esperar("volta", () => a.estado().conexao === "ligada");
  assert.deepEqual([a.estado().fase, a.estado().missao, cofre.dados.get("aparelho")], ["dentro", undefined, CHAVE]);
  assert.ok(!log.join().includes("<b>") && !log.join().includes("aaaa"), "o log não repete o que veio");
});
