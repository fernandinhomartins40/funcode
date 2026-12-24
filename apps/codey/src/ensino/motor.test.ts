import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import type { Missao, Prova } from "../contratos/index.js";
import { carregarCatalogo } from "./conteudo.js";
import { criarMotor, type DepsMotor } from "./motor.js";

const passo = (prova: Prova, titulo = "Faça") => ({ titulo, fazer: "Faça isto.", porque: "Porque sim.", dica: "Olhe ali.", pedidoPronto: null, prova });
const missao = (id: string, provas: (Prova | ReturnType<typeof passo>)[], versao = 1): Missao =>
  ({ id, versao, titulo: `Missão ${id}`, modelo: "pagina", passos: provas.map((p) => ("prova" in p ? p : passo(p))), exercicios: [] }) as Missao;
const catalogo = (...ms: Missao[]) => carregarCatalogo([{ numero: 1, titulo: "t", projeto: "p", missoes: ms }]);
const contem = (texto: string): Prova => ({ tipo: "arquivo-contem", arquivo: "index.html", texto });

function montar(ms: Missao[], base = mkdtempSync(join(tmpdir(), "motor-")), extra: Partial<DepsMotor> = {}) {
  const projetos = new Map(["a", "b"].map((id) => [id, { id, nome: `Projeto ${id}`, pasta: join(base, id) }]));
  for (const p of projetos.values()) mkdirSync(p.pasta, { recursive: true });
  const enviados: { projeto: string; passo: number; versao: number; comGuia: boolean }[] = [];
  const commits: string[] = [];
  const arquivo = join(base, "missoes.json");
  const mudou: (string | undefined)[] = [];
  const m = criarMotor({
    catalogo: catalogo(...ms), arquivo, projeto: (id) => projetos.get(id), aoMudar: (id) => mudou.push(id),
    passoFeito: (p) => (enviados.push({ projeto: p.projeto, passo: p.missao.passo, versao: p.missao.versao, comGuia: p.comGuia }), true),
    envios: async (_p, ja = []) => commits.filter((c) => !ja.includes(c)),
    ...extra,
  });
  for (const p of projetos.values()) m.entrou(p);
  const andamento = (id = "a", missaoId = "s01-m1") => m.estado().andamentos.find((x) => x.projetoId === id && x.missao === missaoId);
  const escrever = (texto: string, id = "a") => writeFileSync(join(base, id, "index.html"), texto);
  return { m, base, arquivo, enviados, commits, mudou, projetos, andamento, escrever, feitos: (id?: string, x?: string) => andamento(id, x)?.feitos };
}

test("cada tipo de prova fecha com o seu sinal, e só com ele", async () => {
  const casos: { prova: Prova; errados: ((x: ReturnType<typeof montar>) => unknown)[]; certo: (x: ReturnType<typeof montar>) => unknown }[] = [
    { prova: { tipo: "abriu", onde: "codigo" }, errados: [(x) => x.m.sinal("a", { tipo: "abriu", onde: "projeto" })], certo: (x) => x.m.sinal("a", { tipo: "abriu", onde: "codigo" }) },
    { prova: { tipo: "valor-mudou", chave: "velocidade" }, errados: [(x) => x.m.sinal("a", { tipo: "valor-mudou", chave: "cor" })], certo: (x) => x.m.sinal("a", { tipo: "valor-mudou", chave: "velocidade" }) },
    { prova: contem("<h1"), errados: [(x) => (x.escrever("<p"), x.m.conferir("a"))], certo: (x) => (x.escrever("<h1"), x.m.conferir("a")) },
    { prova: { tipo: "portao-verde" }, errados: [(x) => x.m.sinal("a", { tipo: "publicou" })], certo: (x) => x.m.sinal("a", { tipo: "portao-verde" }) },
    { prova: { tipo: "salvou-github" }, errados: [(x) => x.m.conferir("a")], certo: (x) => (x.commits.push("c1"), x.m.conferir("a")) },
    { prova: { tipo: "salvou-github" }, errados: [], certo: (x) => x.m.sinal("a", { tipo: "salvou-github", commit: "c9" }) },
    { prova: { tipo: "publicou" }, errados: [(x) => x.m.sinal("a", { tipo: "portao-verde" })], certo: (x) => x.m.sinal("a", { tipo: "publicou" }) },
    { prova: { tipo: "marcou" }, errados: [(x) => x.m.sinal("a", { tipo: "abriu", onde: "projeto" })], certo: (x) => x.m.marcar("a", "s01-m1", 1) },
  ];
  for (const c of casos) {
    const x = montar([missao("s01-m1", [c.prova, { tipo: "marcou" }])]);
    await x.m.abrirEm("a", "s01-m1");
    await x.m.conferir("a");
    if (c.prova.tipo !== "marcou") assert.throws(() => x.m.marcar("a", "s01-m1", 1), /fecha sozinho/, "clicar não fecha");
    for (const errado of c.errados) await errado(x);
    assert.deepEqual(x.feitos(), [], c.prova.tipo);
    await c.certo(x);
    assert.deepEqual(x.feitos(), [0], c.prova.tipo);
    await c.certo(x);
    await x.m.conferir("a");
    assert.equal(x.enviados.length, 1, `${c.prova.tipo}: uma vez só no portal`);
  }
});

test("fora de ordem: o passo feito fecha, o de agora continua sendo o primeiro que falta", async () => {
  const x = montar([missao("s01-m1", [{ tipo: "marcou" }, { tipo: "marcou" }, contem("<h1")])]);
  await x.m.abrirEm("a", "s01-m1");
  x.escrever("<h1");
  await x.m.conferir("a");
  assert.deepEqual([x.feitos(), x.andamento()!.atual], [[2], 0]);
  assert.deepEqual(x.m.lugar("a"), { id: "s01-m1", versao: 1, passo: 1 });
  x.m.marcar("a", "s01-m1", 1);
  x.m.marcar("a", "s01-m1", 2);
  assert.deepEqual([x.feitos(), x.andamento()!.terminou, x.m.lugar("a")], [[0, 1, 2], true, undefined]);
  assert.deepEqual(x.enviados.map((e) => e.passo), [3, 1, 2]);
});

test("passo feito não desfaz quando o arquivo some, e desligar o guia não muda as provas", async () => {
  const x = montar([missao("s01-m1", [contem("<h1"), { tipo: "marcou" }])]);
  x.m.guia(false);
  await x.m.abrirEm("a", "s01-m1");
  x.escrever("<h1");
  await x.m.conferir("a");
  rmSync(join(x.base, "a", "index.html"));
  await x.m.conferir("a");
  x.m.guia(true);
  x.m.marcar("a", "s01-m1", 2);
  assert.deepEqual(x.feitos(), [0, 1]);
  assert.deepEqual(x.enviados.map((e) => e.comGuia), [false, true]);
});

test("dois passos de salvar pedem duas versões; o mesmo commit visto duas vezes conta uma", async () => {
  const x = montar([missao("s01-m1", [{ tipo: "salvou-github" }, { tipo: "salvou-github" }])]);
  x.commits.push("velho");
  await x.m.abrirEm("a", "s01-m1");
  await x.m.conferir("a");
  assert.deepEqual(x.feitos(), [], "o envio de antes da missão não conta");
  x.commits.push("c1");
  await x.m.conferir("a");
  assert.equal(x.m.sinal("a", { tipo: "salvou-github", commit: "c1" }), false);
  assert.deepEqual(x.feitos(), [0]);
  x.commits.push("c2");
  await x.m.conferir("a");
  assert.deepEqual(x.feitos(), [0, 1]);
});

test("o que já estava no arquivo antes da missão não fecha o passo; mudar o arquivo fecha", async () => {
  const x = montar([missao("s01-m1", [contem("<h1"), { tipo: "marcou" }])]);
  x.escrever("<h1>de antes");
  await x.m.abrirEm("a", "s01-m1");
  await x.m.conferir("a");
  assert.deepEqual(x.feitos(), []);
  x.escrever("<h1>mudou");
  await x.m.conferir("a");
  assert.deepEqual(x.feitos(), [0]);
});

test("duas missões no mesmo projeto e a mesma em dois: cada progresso no seu lugar", async () => {
  const x = montar([missao("s01-m1", [{ tipo: "marcou" }, { tipo: "marcou" }]), missao("s01-m2", [{ tipo: "marcou" }])]);
  await x.m.abrirEm("a", "s01-m1");
  await x.m.abrirEm("b", "s01-m1");
  x.m.marcar("a", "s01-m1", 1);
  await x.m.abrirEm("a", "s01-m2");
  assert.throws(() => x.m.marcar("a", "s01-m1", 2), /não está aberta/);
  x.m.marcar("a", "s01-m2", 1);
  await x.m.abrirEm("a", "s01-m1"); // continuar não zera
  assert.deepEqual([x.feitos("a"), x.feitos("a", "s01-m2"), x.feitos("b")], [[0], [0], []]);
  assert.deepEqual(x.m.estado().andamentos.filter((a) => a.aberta).map((a) => [a.projetoId, a.missao]), [["a", "s01-m1"], ["b", "s01-m1"]]);
  assert.equal(x.m.proxima()?.id, "s01-m1", "a primeira da trilha que falta terminar");
  assert.equal(x.m.agora("b")!.projetoId, "b");
  assert.deepEqual([x.m.agora()!.projetoId, x.m.agora()!.passo, x.m.agora()!.total], ["a", 2, 2]);
  await assert.rejects(x.m.abrirEm("a", "s99-m9"), /ainda não tem esta missão/);
  await assert.rejects(x.m.abrirEm("z", "s01-m1"), /Projeto não encontrado/);
});

test("fechar e abrir: tudo volta, e o passo gravado que não entrou na fila entra agora, uma vez", async () => {
  const ms = [missao("s01-m1", [{ tipo: "marcou" }, { tipo: "marcou" }])];
  let aceita = false;
  const pedidos: number[] = [];
  const passoFeito: DepsMotor["passoFeito"] = (p) => aceita && !!pedidos.push(p.missao.passo);
  const x = montar(ms, undefined, { passoFeito });
  await x.m.abrirEm("a", "s01-m1");
  x.m.marcar("a", "s01-m1", 1); // como se o app fechasse entre gravar e pôr na fila
  aceita = true;
  const y = montar(ms, x.base, { passoFeito });
  assert.deepEqual(y.feitos(), [0]);
  y.m.enfileirar("a");
  y.m.enfileirar("a");
  montar(ms, x.base, { passoFeito }).m.enfileirar("a");
  assert.deepEqual(pedidos, [1]);
});

test("disco que recusa a gravação: o passo não fecha pela metade, e fecha quando der", async (t) => {
  t.mock.method(console, "error", () => {});
  const base = mkdtempSync(join(tmpdir(), "motor-"));
  mkdirSync(join(base, "dados"));
  const x = montar([missao("s01-m1", [contem("<h1"), { tipo: "marcou" }])], base, { arquivo: join(base, "dados", "missoes.json") });
  await x.m.abrirEm("a", "s01-m1");
  rmSync(join(base, "dados"), { recursive: true });
  writeFileSync(join(base, "dados"), "no lugar da pasta");
  x.escrever("<h1");
  await x.m.conferir("a");
  assert.deepEqual([x.feitos(), x.enviados], [[], []]);
  assert.throws(() => x.m.marcar("a", "s01-m1", 2));
  rmSync(join(base, "dados"));
  mkdirSync(join(base, "dados"));
  await x.m.conferir("a");
  assert.deepEqual([x.feitos(), x.enviados.length], [[0], 1]);
});

test("arquivo estragado: a cópia assume, o estragado fica guardado e o projeto não é tocado", async (t: TestContext) => {
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  const ms = [missao("s01-m1", [{ tipo: "marcou" }, { tipo: "marcou" }])];
  const x = montar(ms);
  await x.m.abrirEm("a", "s01-m1");
  await x.m.abrirEm("b", "s01-m1");
  x.m.marcar("a", "s01-m1", 1);
  x.escrever("meu trabalho");
  const inteiro = readFileSync(x.arquivo, "utf8");
  const guardados = () => readdirSync(x.base).filter((f) => f.includes("corrompido")).length;

  for (const ruim of ["", "{", "[]", "null", '{"projetos":7}', inteiro.slice(0, -30)]) {
    writeFileSync(x.arquivo, ruim);
    writeFileSync(`${x.arquivo}.copia`, inteiro);
    assert.deepEqual(montar(ms, x.base).feitos(), [0], ruim);
  }
  assert.ok(guardados() >= 1);
  // Os dois com problema: salva o projeto que ainda dá para ler.
  const meio = JSON.parse(inteiro);
  meio.projetos.b.missoes = "x";
  for (const f of [x.arquivo, `${x.arquivo}.copia`]) writeFileSync(f, JSON.stringify(meio));
  const y = montar(ms, x.base);
  assert.deepEqual([y.feitos("a"), y.feitos("b")], [[0], undefined]);
  // Nada para ler: começa de novo, sem derrubar nada.
  for (const f of [x.arquivo, `${x.arquivo}.copia`]) writeFileSync(f, "{{{");
  assert.deepEqual(montar(ms, x.base).m.estado(), { guia: true, andamentos: [] });
  assert.equal(readFileSync(join(x.base, "a", "index.html"), "utf8"), "meu trabalho");
});

test("versão nova da missão: os passos iguais continuam feitos, e o progresso antigo fica guardado", async () => {
  const v1 = missao("s01-m1", [passo({ tipo: "marcou" }, "Leia"), contem("<h1"), passo({ tipo: "marcou" }, "Teste")]);
  const x = montar([v1]);
  await x.m.abrirEm("a", "s01-m1");
  x.m.marcar("a", "s01-m1", 1);
  x.escrever("<h1");
  await x.m.conferir("a");
  // Entrou um passo no começo, "Leia" saiu e o do arquivo mudou de lugar.
  const v2 = missao("s01-m1", [passo({ tipo: "marcou" }, "Novo"), passo({ tipo: "marcou" }, "Teste"), contem("<h1")], 2);
  const y = montar([v2], x.base);
  assert.deepEqual([y.feitos(), y.andamento()!.atual], [[2], 0]);
  y.m.enfileirar("a");
  assert.deepEqual(y.enviados, [{ projeto: "Projeto a", passo: 3, versao: 2, comGuia: true }], "o portal conta por versão");
  const guardado = JSON.parse(readFileSync(x.arquivo, "utf8")).projetos.a.missoes["s01-m1"];
  assert.deepEqual(guardado.map((r: any) => [r.versao, Object.keys(r.feitos)]), [[1, ["1", "2"]], [2, ["3"]]]);
  y.m.marcar("a", "s01-m1", 1);
  y.m.marcar("a", "s01-m1", 2);
  assert.equal(y.andamento()!.terminou, true);
  // Terminada não reabre, e missão que saiu do Codey não apaga o que foi feito.
  assert.equal(montar([{ ...v2, versao: 3, passos: [...v2.passos, passo({ tipo: "publicou" })] }], x.base).andamento()!.terminou, true);
  assert.deepEqual(montar([], x.base).m.estado().andamentos, []);
  assert.equal(montar([v2], x.base).andamento()!.terminou, true);
});

test("projeto que sai e volta para o painel traz o progresso; outro com o mesmo id não herda", async () => {
  const x = montar([missao("s01-m1", [{ tipo: "marcou" }, { tipo: "marcou" }])]);
  await x.m.abrirEm("a", "s01-m1");
  x.m.marcar("a", "s01-m1", 1);
  const p = x.projetos.get("a")!;
  x.m.saiu(p);
  x.m.entrou({ id: "a", pasta: join(x.base, "outra") });
  assert.equal(x.andamento("a"), undefined);
  x.m.entrou({ id: "b", pasta: p.pasta.toUpperCase() });
  assert.deepEqual(x.feitos("b"), [0]);
});

test("preparar antes de o projeto existir: se o app fechar aí, o projeto já entra com a missão", async () => {
  const ms = [missao("s01-m1", [{ tipo: "abriu", onde: "projeto" }, { tipo: "marcou" }])];
  const x = montar(ms);
  await x.m.preparar(join(x.base, "a"), "s01-m1");
  assert.deepEqual(montar(ms, x.base).feitos("a"), []);
  await x.m.preparar(join(x.base, "b"), "s01-m1");
  x.m.desistir(join(x.base, "b"));
  assert.equal(montar(ms, x.base).andamento("b"), undefined);
  assert.ok(existsSync(join(x.base, "b")));
});
