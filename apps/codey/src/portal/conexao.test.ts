import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { criarConexao, TEMPOS, type SituacaoConexao } from "./conexao.js";
import { esperar, pausa, ponteFalsa } from "./ponte-falsa.js";

const CHAVE = `fcd_${"c".repeat(43)}`;
async function montar(t: TestContext, op: { conferir?: () => Promise<boolean>; tempos?: Partial<typeof TEMPOS>; sortear?: () => number } = {}) {
  const ponte = await ponteFalsa();
  const situacoes: SituacaoConexao[] = [];
  const recebidas: any[] = [];
  const log: string[] = [];
  const c = criarConexao({
    ponte: ponte.url,
    chave: () => CHAVE,
    aoAbrir: () => {},
    aoReceber: (m) => recebidas.push(m),
    aoMudar: (s) => situacoes.push(s),
    conferirChave: op.conferir ?? (async () => true),
    registrar: (x) => log.push(x),
    tempos: { primeira: 20, maxima: 80, estavel: 5000, silencio: 3000, suspensa: 300, pausa: 200, ...op.tempos },
    sortear: op.sortear ?? (() => 1),
  });
  t.after(async () => (c.desligar(), await ponte.fechar()));
  c.ligar();
  return { ponte, c, situacoes, recebidas, log };
}

test("entra com a chave no cabeçalho, sem Origin, e some sem insistir ao desligar", async (t) => {
  const { ponte, c, situacoes } = await montar(t);
  await esperar("ligar", () => c.situacao() === "ligada");
  assert.deepEqual([ponte.entradas[0].chave, ponte.entradas[0].origem, ponte.entradas[0].caminho], [`Bearer ${CHAVE}`, undefined, "/codey"]);
  c.desligar();
  await pausa(120);
  assert.deepEqual([ponte.entradas.length, situacoes], [1, ["conectando", "ligada", "desligada"]]);
});

test("queda e reinício: volta sozinho com espera que dobra até o teto", async (t) => {
  const { ponte, c } = await montar(t);
  await esperar("ligar", () => c.situacao() === "ligada");
  ponte.recusar = 503;
  ponte.ws!.close(1012);
  await esperar("tentativas", () => ponte.entradas.length >= 6);
  const vaos = ponte.entradas.slice(2).map((e, i) => e.quando - ponte.entradas[i + 1].quando);
  assert.ok(vaos[0] >= 35 && vaos[1] >= 75 && vaos[2] >= 75 && vaos[2] < 400, `vãos ${vaos}`);
  ponte.recusar = 0;
  await esperar("voltar", () => c.situacao() === "ligada");
});

test("a espera é sorteada entre metade e o valor inteiro", async (t) => {
  const { ponte, c } = await montar(t, { sortear: () => 0, tempos: { primeira: 200, maxima: 200 } });
  await esperar("ligar", () => c.situacao() === "ligada");
  const caiu = Date.now();
  ponte.ws!.terminate();
  await esperar("voltar", () => ponte.entradas.length === 2);
  const vao = ponte.entradas[1].quando - caiu;
  assert.ok(vao >= 95 && vao < 190, String(vao));
});

for (const [nome, provocar] of [
  ["HTTP 401", (p: any) => ((p.recusar = 401), p.ws.terminate())],
  ["fechamento 4401", (p: any) => p.ws.close(4401)],
] as const)
  test(`${nome}: confere no portal; chave morta não insiste`, async (t) => {
    let conferiu = 0;
    const { ponte, c } = await montar(t, { conferir: async () => (conferiu++, false) });
    await esperar("ligar", () => c.situacao() === "ligada");
    provocar(ponte);
    await esperar("conferir", () => conferiu === 1);
    const n = ponte.entradas.length;
    await pausa(200);
    assert.deepEqual([ponte.entradas.length, conferiu], [n, 1]);
  });

test("401 com a chave ainda boa no portal: tenta de novo", async (t) => {
  const { ponte, c } = await montar(t);
  await esperar("ligar", () => c.situacao() === "ligada");
  ponte.ws!.close(4401);
  await esperar("voltar", () => ponte.entradas.length === 2 && c.situacao() === "ligada");
});

for (const [codigo, http, situacao, espera] of [[4403, 403, "suspensa", 300], [4409, 0, "outro-lugar", 200], [4429, 429, "excesso", 200]] as const)
  test(`${codigo}${http ? ` e HTTP ${http}` : ""}: ${situacao}, com a espera longa`, async (t) => {
    const { ponte, c } = await montar(t);
    await esperar("ligar", () => c.situacao() === "ligada");
    ponte.recusar = http;
    ponte.ws!.close(codigo);
    await esperar(situacao, () => c.situacao() === situacao);
    const desde = Date.now();
    await esperar("segunda entrada", () => ponte.entradas.length === 2);
    assert.ok(ponte.entradas[1].quando - desde >= espera - 30);
    if (!http) return;
    await esperar("continuar na mesma situação", () => c.situacao() === situacao);
    // O aluno pede para tentar já.
    ponte.recusar = 0;
    await pausa(30);
    c.tentarAgora();
    await esperar("ligar", () => c.situacao() === "ligada");
  });

test("sem ping da ponte: encerra e reconecta; com ping, fica", async (t) => {
  const { ponte, c } = await montar(t, { tempos: { silencio: 150 } });
  await esperar("ligar", () => c.situacao() === "ligada");
  for (let i = 0; i < 6; i++) await pausa(50), ponte.ws!.ping();
  assert.equal(ponte.entradas.length, 1);
  // Mensagem não conta como ping: uma ponte muda pela metade também cai.
  const vivo = setInterval(() => ponte.ws!.send("{}"), 50);
  t.after(() => clearInterval(vivo));
  await esperar("reconectar", () => ponte.entradas.length === 2);
});

test("avalanche de pings é cortada como a de mensagens", async (t) => {
  const { ponte, c } = await montar(t, { tempos: { pausa: 100_000 } });
  await esperar("ligar", () => c.situacao() === "ligada");
  for (let i = 0; i < 300; i++) ponte.ws!.ping();
  await esperar("corte", () => c.situacao() === "excesso");
});

test("ponte que não abre a conexão não segura o Codey, e redirecionamento não leva a chave", async (t) => {
  const { ponte, c } = await montar(t);
  await esperar("ligar", () => c.situacao() === "ligada");
  ponte.recusar = 302;
  ponte.ws!.terminate();
  await esperar("insistir no mesmo endereço", () => ponte.entradas.length >= 3);
  assert.ok(ponte.entradas.every((e) => e.caminho === "/codey"));
});

test("saída respeita o ritmo da ponte e não guarda nada com a conexão caída", async (t) => {
  const { ponte, c } = await montar(t);
  const fala = (n: number) => ({ versao: 1, tipo: "fala", autor: "ia", texto: `n${n}` }) as const;
  assert.equal(c.mandar(fala(0)), false);
  await esperar("ligar", () => c.situacao() === "ligada");
  for (let i = 1; i <= 45; i++) assert.equal(c.mandar(fala(i)), true);
  await pausa(100);
  assert.ok(ponte.chegou.length >= 40 && ponte.chegou.length < 45, String(ponte.chegou.length));
  await esperar("o resto, em ordem", () => ponte.chegou.length === 45);
  assert.deepEqual(ponte.chegou.map((m) => m.texto), Array.from({ length: 45 }, (_, i) => `n${i + 1}`));
});
