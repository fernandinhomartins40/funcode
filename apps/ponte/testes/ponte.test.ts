import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import net from "node:net";
import path from "node:path";
import { after, before, test } from "node:test";
import { setTimeout as esperar } from "node:timers/promises";
import { mensagemDaNuvem, mensagemParaTela } from "@funcode/contratos";
import pg from "pg";
import { WebSocket } from "ws";
import { iniciar, type Opcoes } from "../src/ponte.ts";
import { abrirTela, acompanhar, calma, ligarCodey, portaLivre, PORTAL, subirBanco, type BancoDeTeste, type Cliente } from "./apoio.ts";

let banco: BancoDeTeste;
let porta = 0;
let servico: ChildProcess;
let log = "";
/** Tudo que não pode aparecer no log nem no banco. */
const segredos: string[] = [];

/** A ponte como ela roda no ar: outro processo. */
async function subirServico() {
  servico = spawn(process.execPath, [path.join(import.meta.dirname, "../src/servidor.ts")], { env: { ...process.env, DATABASE_URL: banco.url, PORTAL_ORIGEM: PORTAL, PORT: String(porta) }, stdio: ["ignore", "pipe", "pipe"] });
  servico.stdout!.on("data", (d) => (log += d));
  servico.stderr!.on("data", (d) => (log += d));
  for (let i = 0; i < 100; i++) {
    if (await fetch(`http://127.0.0.1:${porta}/saude`).then((r) => r.ok, () => false)) return;
    await esperar(100);
  }
  throw new Error(`A ponte não subiu: ${log}`);
}
const matarServico = () => new Promise<void>((ok) => (servico.once("exit", () => ok()), servico.kill("SIGKILL")));

/** Outra ponte, neste processo, com limites pequenos. */
async function comLimites(limites: Opcoes["limites"], usar: (porta: number, eventos: string[]) => Promise<void>) {
  const eventos: string[] = [];
  const p = await iniciar({ bancoUrl: banco.url, portal: PORTAL, porta: 0, limites, registrar: (e, d) => eventos.push(JSON.stringify({ e, ...d })) });
  try {
    for (let i = 0; i < 50 && !(await fetch(`http://127.0.0.1:${p.porta}/saude`)).ok; i++) await esperar(100);
    await usar(p.porta, eventos);
  } finally {
    await p.parar();
  }
}

before(async () => {
  banco = await subirBanco();
  porta = await portaLivre();
  await subirServico();
});
after(async () => {
  await matarServico();
  await banco.parar();
});

const situacao = (projeto = "Jogo", ia = "pronta") => ({ versao: 1, tipo: "situacao", projeto, missao: null, ia });
const fala = (texto: string) => ({ versao: 1, tipo: "fala", autor: "ia", texto });
const comando = (aparelho: string, mensagem: object = { versao: 1, tipo: "parar", projeto: "Jogo" }, envio = 1) => ({ versao: 1, tipo: "comando", envio, aparelho, mensagem });
const passo = (n: number, mais: object = {}) => ({ versao: 1, tipo: "passo-feito", projeto: "Jogo", missao: { id: "s01-m1", versao: 2, passo: n }, comGuia: true, feitoEm: new Date().toISOString(), ...mais });

async function pessoa(nome = "Aluno", p = porta) {
  const id = await banco.aluno(nome);
  const { id: aparelho, chave } = await banco.aparelho(id, `PC de ${nome}`);
  const sessao = await banco.sessao(id);
  segredos.push(chave);
  return {
    id, aparelho, chave, sessao,
    async codey() {
      const c = ligarCodey(p, chave);
      assert.equal(await c.entrada(), "aberta");
      return c;
    },
    async tela() {
      const b = await banco.bilhete(sessao);
      segredos.push(b);
      const t = abrirTela(p, b);
      assert.equal(await t.entrada(), "aberta");
      await t.mensagem((m) => m.tipo === "aparelhos", "lista de aparelhos");
      return t;
    },
  };
}
const ligado = (t: Cliente, id: string, valor: boolean) => t.ate(() => t.chegou.filter((m) => m.tipo === "aparelhos").at(-1)?.aparelhos.find((a: any) => a.id === id)?.ligado === valor || undefined, `aparelho ligado=${valor}`);
const doAparelho = (t: Cliente) => t.chegou.filter((m) => m.tipo === "do-aparelho").map((m) => m.mensagem);

// ---------- Conversa entre o Codey e a tela ----------

test("o que sai do Codey chega à tela do dono, e o comando da tela chega ao Codey", async () => {
  const a = await pessoa("Ana");
  const [codey, tela] = [await a.codey(), await a.tela()];
  await ligado(tela, a.aparelho, true);
  for (const m of [situacao(), fala("Vou criar o placar."), { versao: 1, tipo: "pedido", pedido: crypto.randomUUID(), acao: "mudar-arquivo", resumo: "Mudar jogo.js" }]) {
    codey.mandar(m);
    assert.deepEqual((await tela.mensagem((x) => x.tipo === "do-aparelho" && x.mensagem.tipo === m.tipo)).mensagem, m);
  }
  const ordens = [
    { versao: 1, tipo: "parar", projeto: "Jogo" },
    { versao: 1, tipo: "mandar-mensagem", projeto: "Jogo", texto: "Coloque um placar" },
    { versao: 1, tipo: "responder-pedido", pedido: crypto.randomUUID(), resposta: "permitir" },
    { versao: 1, tipo: "abrir-missao", missao: { id: "s01-m1", versao: 2 } },
  ];
  for (const [i, m] of ordens.entries()) {
    tela.mandar(comando(a.aparelho, m, i + 10));
    await tela.mensagem((x) => x.tipo === "enviado" && x.envio === i + 10);
    assert.deepEqual(await codey.mensagem((x) => x.tipo === m.tipo), m);
  }
  // Nada além da lista fechada, nos dois sentidos.
  for (const m of codey.chegou) assert.equal(mensagemDaNuvem.safeParse(m).success, true, JSON.stringify(m));
  for (const m of tela.chegou) assert.equal(mensagemParaTela.safeParse(m).success, true, JSON.stringify(m));
  const registros = await banco.sql(`SELECT "acao", "tipo" FROM "ponte_registros" WHERE "userId" = $1 ORDER BY "criadoEm"`, [a.id]);
  assert.deepEqual(registros, [{ acao: "conectar", tipo: null }, ...ordens.map((m) => ({ acao: "comando", tipo: m.tipo }))]);
});

test("a tela que abre depois já recebe a última situação e o pedido aberto; respondido, o pedido some", async () => {
  const a = await pessoa();
  const codey = await a.codey();
  const pedido = { versao: 1, tipo: "pedido", pedido: crypto.randomUUID(), acao: "rodar-comando", resumo: "Rodar os testes" };
  codey.mandar(situacao("Quiz", "esperando-permissao"));
  codey.mandar(pedido);
  await (await a.tela()).mensagem((m) => m.tipo === "aparelhos" || m.tipo === "do-aparelho");
  await calma();
  const t = await a.tela();
  assert.deepEqual(t.chegou[0].aparelhos.map((x: any) => [x.nome, x.situacao, x.pedido]), [["PC de Aluno", situacao("Quiz", "esperando-permissao"), pedido]]);
  codey.mandar(situacao("Quiz", "trabalhando"));
  await t.mensagem((m) => m.tipo === "do-aparelho");
  assert.equal((await a.tela()).chegou[0].aparelhos[0].pedido, null);
  // PC desligado aparece como desligado, sem pedido pendurado.
  codey.ws.close();
  await ligado(t, a.aparelho, false);
  // A tela é avisada na hora; a gravação no banco termina logo depois.
  let gravou = null;
  for (let i = 0; i < 50 && gravou !== true; i++) {
    if (i) await esperar(50);
    gravou = (await banco.sql(`SELECT "desligadoEm" >= "ultimoContatoEm" AS ok FROM "dispositivos" WHERE "id" = $1`, [a.aparelho]))[0].ok;
  }
  assert.equal(gravou, true);
});

test("vários aparelhos do mesmo aluno: o comando vai só para o escolhido", async () => {
  const a = await pessoa();
  const outro = await banco.aparelho(a.id, "Notebook");
  const [pc, notebook, tela] = [await a.codey(), ligarCodey(porta, outro.chave), await a.tela()];
  await notebook.entrada();
  await ligado(tela, outro.id, true);
  tela.mandar(comando(outro.id));
  await notebook.mensagem((m) => m.tipo === "parar");
  await calma();
  assert.equal(pc.chegou.length, 0);
});

// ---------- Isolamento ----------

test("aluno B não recebe nada de A nem comanda o PC de A, mesmo sabendo o id", async () => {
  const [a, b] = [await pessoa("Alfa"), await pessoa("Beta")];
  const [codeyA, telaA, codeyB, telaB] = [await a.codey(), await a.tela(), await b.codey(), await b.tela()];
  codeyA.mandar(situacao("Projeto da Alfa"));
  codeyA.mandar(fala("segredo da Alfa"));
  await telaA.mensagem((m) => m.tipo === "do-aparelho" && m.mensagem.tipo === "fala");
  // O id certo do aparelho de A, na conexão de B: igual a um aparelho que não existe.
  const antes = telaB.chegou.length;
  telaB.mandar(comando(a.aparelho, undefined, 7));
  telaB.mandar(comando("naoexiste123", undefined, 8));
  const [r7, r8] = [await telaB.mensagem((m) => m.envio === 7), await telaB.mensagem((m) => m.envio === 8)];
  assert.deepEqual([r7.tipo, r7.motivo, r8.tipo, r8.motivo], ["recusado", "aparelho-desligado", "recusado", "aparelho-desligado"]);
  // Identidade dentro da mensagem não existe: qualquer campo a mais derruba a mensagem inteira.
  for (const m of [{ ...situacao(), aluno: a.id }, { ...situacao(), userId: a.id }, { ...situacao(), aparelho: a.aparelho }]) codeyB.mandar(m);
  for (const m of [{ ...comando(b.aparelho), aluno: a.id }, comando(b.aparelho, { versao: 1, tipo: "parar", projeto: "Jogo", aparelho: a.aparelho })]) telaB.mandar(m);
  await telaB.ate(() => telaB.chegou.filter((m) => m.motivo === "mensagem-invalida").length === 2 || undefined, "duas recusas");
  await calma();
  assert.equal(codeyA.chegou.length, 0);
  assert.equal(codeyB.chegou.length, 0);
  assert.equal(telaA.chegou.filter((m) => m.tipo === "do-aparelho").length, 2);
  assert.deepEqual(doAparelho(telaB), []);
  assert.doesNotMatch(JSON.stringify(telaB.chegou.slice(antes)) + JSON.stringify(telaB.chegou), /Alfa/);
  assert.equal((await banco.sql(`SELECT 1 FROM "ponte_registros" WHERE "userId" = $1 AND "acao" = 'comando'`, [b.id])).length, 0);
});

// ---------- Lista fechada ----------

test("fora da lista, campo extra, versão errada, caminho e código são recusados e não passam", async () => {
  const a = await pessoa();
  const [codey, tela] = [await a.codey(), await a.tela()];
  const ruinsDoCodey = [
    "isto não é json", "[]", { versao: 1, tipo: "ler-arquivo", caminho: "x" }, { ...situacao(), versao: 2 }, { versao: 1, tipo: "parar", projeto: "Jogo" },
    { ...situacao(), extra: 1 }, fala("Está em C:\\Users\\Ana\\jogo"), fala("```js\nx\n```"),
  ];
  for (const m of ruinsDoCodey) codey.mandar(m);
  codey.mandar(fala("esta passa"));
  await tela.mensagem((m) => m.tipo === "do-aparelho");
  assert.deepEqual(doAparelho(tela), [fala("esta passa")]);
  const ruinsDaTela = [
    { versao: 1, tipo: "parar", projeto: "Jogo" },
    comando(a.aparelho, { versao: 1, tipo: "rodar-comando", comando: "dir" }),
    comando(a.aparelho, { versao: 1, tipo: "parar" }),
    comando(a.aparelho, { versao: 1, tipo: "mandar-mensagem", projeto: "Jogo", texto: "/logout" }),
    comando(a.aparelho, situacao()),
    { ...comando(a.aparelho), versao: 3 },
  ];
  for (const m of ruinsDaTela) tela.mandar(m);
  await tela.ate(() => tela.chegou.filter((m) => m.tipo === "recusado").length === ruinsDaTela.length || undefined, "todas as recusas");
  await calma();
  assert.equal(codey.chegou.length, 0);
});

test("é repassada a mensagem já validada, nunca o texto que chegou", async () => {
  const a = await pessoa();
  const [codey, tela] = [await a.codey(), await a.tela()];
  // Chave repetida: cada programa lê uma. Só a que foi validada pode seguir.
  tela.ws.send(`{"versao":1,"tipo":"comando","envio":1,"aparelho":"${a.aparelho}","mensagem":{"versao":1,"tipo":"parar","projeto":"Outro","projeto":"Jogo"}}`);
  await codey.mensagem((m) => m.tipo === "parar");
  const bruto = await new Promise<string>((ok) => {
    codey.ws.once("message", (d) => ok(String(d)));
    tela.ws.send(`{"versao":1,"tipo":"comando","envio":2,"aparelho":"${a.aparelho}","mensagem":  {"versao":1,"tipo":"parar","projeto":"Outro",   "projeto":"Jogo"}}`);
  });
  assert.equal(bruto, '{"versao":1,"tipo":"parar","projeto":"Jogo"}');
});

test("mensagem gigante encerra a conexão, dos dois lados", async () => {
  const a = await pessoa();
  const [codey, tela] = [await a.codey(), await a.tela()];
  codey.mandar("x".repeat(17 * 1024));
  assert.equal(await codey.fim(), 1009);
  tela.mandar("x".repeat(5 * 1024 * 1024));
  assert.equal(await tela.fim(), 1009);
});

test("mensagem demais: o excesso não passa e a conexão cai", async () => {
  const a = await pessoa();
  const [codey, tela] = [await a.codey(), await a.tela()];
  for (let i = 0; i < 40; i++) tela.mandar(comando(a.aparelho, undefined, i));
  assert.equal(await tela.fim(), 4429);
  await calma();
  assert.ok(codey.chegou.length <= 12, `passaram ${codey.chegou.length}`);
  for (let i = 0; i < 200; i++) codey.mandar(fala(`n ${i}`));
  assert.equal(await codey.fim(), 4429);
});

// ---------- Quem entra ----------

test("sem credencial certa ninguém entra", async () => {
  const a = await pessoa();
  const nova = `fcd_${randomBytes(32).toString("base64url")}`;
  for (const chave of ["", "x", nova, a.chave.slice(0, -1), a.chave.toUpperCase()]) assert.equal(await ligarCodey(porta, chave).entrada(), 401);
  // Navegador não entra pela porta do Codey, e a chave do aparelho não abre a tela.
  assert.equal(await ligarCodey(porta, a.chave, { Origin: PORTAL }).entrada(), 403);
  assert.equal(await abrirTela(porta, a.chave).entrada(), 401);
  // Chave ou bilhete na URL não valem.
  for (const url of [`/codey?chave=${a.chave}`, "/codey/", "/", "/tela?bilhete=x"]) assert.equal(await acompanhar(new WebSocket(`ws://127.0.0.1:${porta}${url}`, { headers: { Authorization: `Bearer ${a.chave}` } })).entrada(), 404);
  assert.equal((await fetch(`http://127.0.0.1:${porta}/codey`)).status, 426);
  assert.equal((await fetch(`http://127.0.0.1:${porta}/x`)).status, 404);
});

test("bilhete da tela: outra origem, vencido, repetido ou de sessão encerrada não entra", async () => {
  const a = await pessoa();
  for (const origem of ["https://mau.exemplo", `${PORTAL}.mau.exemplo`, "http://portal.exemplo.test", "null"]) assert.equal(await abrirTela(porta, await banco.bilhete(a.sessao), origem).entrada(), 403);
  assert.equal(await abrirTela(porta, await banco.bilhete(a.sessao, -1)).entrada(), 401);
  const b = await banco.bilhete(a.sessao);
  // Duas ao mesmo tempo com o mesmo bilhete: só uma entra.
  const duas = await Promise.all([abrirTela(porta, b).entrada(), abrirTela(porta, b).entrada()]);
  assert.deepEqual(duas.map(String).sort(), ["401", "aberta"]);
  assert.equal(await abrirTela(porta, b).entrada(), 401);
  const vencida = await banco.sessao(a.id, -1);
  assert.equal(await abrirTela(porta, await banco.bilhete(vencida)).entrada(), 401);
  const outro = await banco.bilhete(a.sessao);
  await banco.sql(`DELETE FROM "sessions" WHERE "id" = $1`, [a.sessao]);
  assert.equal(await abrirTela(porta, outro).entrada(), 401);
});

test("a mesma chave em outro lugar substitui a conexão antiga, que não desliga a nova", async () => {
  const a = await pessoa();
  const [um, tela] = [await a.codey(), await a.tela()];
  const dois = await a.codey();
  assert.equal(await um.fim(), 4409);
  await calma();
  await ligado(tela, a.aparelho, true);
  tela.mandar(comando(a.aparelho));
  await dois.mensagem((m) => m.tipo === "parar");
  assert.equal(um.chegou.length, 0);
});

// ---------- Perder o direito, na hora ----------

const rapido = async (c: Cliente, codigo: number) => {
  const t = Date.now();
  assert.equal(await c.fim(), codigo);
  assert.ok(Date.now() - t < 1500, `demorou ${Date.now() - t} ms`);
};

test("revogar derruba na hora só aquele aparelho, e a chave não entra mais", async () => {
  const a = await pessoa();
  const outro = await banco.aparelho(a.id, "Notebook");
  const [pc, notebook, tela] = [await a.codey(), ligarCodey(porta, outro.chave), await a.tela()];
  await notebook.entrada();
  await banco.sql(`UPDATE "dispositivos" SET "revogadoEm" = now(), "revogadoMotivo" = 'aluno' WHERE "id" = $1`, [a.aparelho]);
  await rapido(pc, 4401);
  assert.equal(await ligarCodey(porta, a.chave).entrada(), 401);
  tela.mandar(comando(a.aparelho, undefined, 5));
  assert.equal((await tela.mensagem((m) => m.envio === 5)).motivo, "aparelho-desligado");
  await tela.ate(() => tela.chegou.filter((m) => m.tipo === "aparelhos").at(-1).aparelhos.length === 1 || undefined, "sair da lista");
  assert.equal(notebook.aberto() && tela.aberto(), true);
  assert.deepEqual(await banco.sql(`SELECT "acao", "tipo" FROM "ponte_registros" WHERE "userId" = $1 AND "acao" = 'revogar'`, [a.id]), [{ acao: "revogar", tipo: "aluno" }]);
});

test("suspender derruba o Codey e a tela, sem revogar; reativada, a mesma chave volta", async () => {
  const [a, b] = [await pessoa(), await pessoa()];
  const [codey, tela, codeyB] = [await a.codey(), await a.tela(), await b.codey()];
  const guardado = await banco.bilhete(a.sessao);
  await banco.sql(`UPDATE "users" SET "situacao" = 'SUSPENSO' WHERE "id" = $1`, [a.id]);
  await Promise.all([rapido(codey, 4403), rapido(tela, 4403)]);
  assert.equal(await ligarCodey(porta, a.chave).entrada(), 403);
  assert.equal(await abrirTela(porta, guardado).entrada(), 401);
  assert.equal(codeyB.aberto(), true);
  await banco.sql(`UPDATE "users" SET "situacao" = 'ATIVO' WHERE "id" = $1`, [a.id]);
  await a.codey();
});

test("senha nova revoga todos os computadores e derruba as telas das outras sessões", async () => {
  const a = await pessoa();
  const outra = await banco.sessao(a.id);
  const [codey, tela, telaDeFora] = [await a.codey(), await a.tela(), abrirTela(porta, await banco.bilhete(outra))];
  await telaDeFora.entrada();
  // O mesmo que o portal faz: grava a senha e apaga as sessões, menos a atual.
  await banco.sql(`UPDATE "users" SET "senhaHash" = 'nova' WHERE "id" = $1`, [a.id]);
  await banco.sql(`DELETE FROM "sessions" WHERE "userId" = $1 AND "id" <> $2`, [a.id, a.sessao]);
  await Promise.all([rapido(codey, 4401), rapido(telaDeFora, 4401)]);
  assert.equal(tela.aberto(), true);
  assert.equal(await ligarCodey(porta, a.chave).entrada(), 401);
});

test("aviso perdido ou sessão vencida: a conferência periódica derruba", async () => {
  await comLimites({ conferirMs: 200 }, async (p) => {
    const a = await pessoa("Aluno", p);
    const [codey, tela] = [await a.codey(), await a.tela()];
    // Vencer a sessão não gera aviso nenhum.
    await banco.sql(`UPDATE "sessions" SET "expiraEm" = now() - interval '2 days' WHERE "id" = $1`, [a.sessao]);
    await rapido(tela, 4401);
    // Revogado com os avisos desligados no banco, como se um tivesse se perdido.
    await banco.sql(`ALTER TABLE "dispositivos" DISABLE TRIGGER USER`);
    await banco.sql(`UPDATE "dispositivos" SET "revogadoEm" = now() WHERE "id" = $1`, [a.aparelho]);
    await banco.sql(`ALTER TABLE "dispositivos" ENABLE TRIGGER USER`);
    await rapido(codey, 4401);
  });
});

test("a escuta dos avisos cai: reconecta sozinha e a revogação volta a ser na hora", async () => {
  const a = await pessoa();
  const codey = await a.codey();
  await banco.sql(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = 'ponte'`);
  await codey.ate(() => log.includes('"banco-fora"') || undefined, "perceber a queda");
  for (let i = 0; i < 50 && !(await fetch(`http://127.0.0.1:${porta}/saude`)).ok; i++) await esperar(100);
  assert.equal(codey.aberto(), true);
  await banco.sql(`UPDATE "dispositivos" SET "revogadoEm" = now() WHERE "id" = $1`, [a.aparelho]);
  await rapido(codey, 4401);
});

// ---------- Progresso ----------

test("passo-feito repetido grava uma vez só; do futuro ou de missão que não existe, nenhuma", async () => {
  const a = await pessoa();
  const [codey, tela] = [await a.codey(), await a.tela()];
  const m = passo(1, { feitoEm: "2026-12-23T10:00:00.000Z" });
  codey.mandar(m);
  codey.mandar(m);
  codey.mandar(passo(1, { feitoEm: "2026-12-23T11:00:00.000Z", comGuia: false }));
  codey.mandar(passo(2, { feitoEm: new Date(Date.now() + 60 * 60_000).toISOString() }));
  codey.mandar(passo(9));
  codey.mandar(passo(1, { missao: { id: "s02-m1", versao: 1, passo: 1 } }));
  codey.mandar(passo(1, { missao: { id: "s01-m1", versao: 3, passo: 1 } }));
  codey.mandar(passo(3));
  await tela.mensagem((x) => x.tipo === "do-aparelho" && x.mensagem.missao?.passo === 3);
  const linhas = await banco.sql(`SELECT "passo", "comGuia", to_char("feitoEm", 'YYYY-MM-DD HH24:MI') AS em FROM "progresso_missoes" WHERE "userId" = $1 ORDER BY "passo"`, [a.id]);
  assert.deepEqual(linhas.map((l) => l.passo), [1, 3]);
  assert.deepEqual(linhas[0], { passo: 1, comGuia: true, em: "2026-12-23 10:00" });
  assert.deepEqual(await banco.sql(`SELECT "nome", "tipo", "missaoAtualId" FROM "projetos_aluno" WHERE "userId" = $1`, [a.id]), [{ nome: "Jogo", tipo: "pagina", missaoAtualId: "s01-m1" }]);
});

// ---------- Limites ----------

test("cliente lento é cortado sem atrapalhar os outros", async () => {
  await comLimites({ codey: { rajada: 5000, porSegundo: 5000 }, pendentes: 5000, bytesFila: 32 * 1024 }, async (p, eventos) => {
    const a = await pessoa("Aluno", p);
    const [codey, lenta, boa] = [await a.codey(), await a.tela(), await a.tela()];
    // Para de ler do socket: o sistema enche e a fila começa a crescer na ponte.
    (lenta.ws as unknown as { _socket: net.Socket })._socket.pause();
    const texto = "a".repeat(2000);
    for (let i = 0; i < 4000 && !eventos.some((e) => e.includes('"lenta"')); i++) {
      codey.mandar(fala(texto));
      if (i % 20 === 0) await esperar(5);
    }
    assert.ok(eventos.some((e) => e.includes('"lenta"')), "a tela lenta não caiu");
    codey.mandar(fala("fim"));
    await boa.mensagem((m) => m.mensagem?.texto === "fim");
    assert.equal(boa.aberto() && codey.aberto(), true);
  });
});

test("limites de telas por aluno, conexões por endereço, tentativas e conexão muda", async () => {
  await comLimites({ telasPorAluno: 2 }, async (p) => {
    const a = await pessoa("Aluno", p);
    await a.tela();
    await a.tela();
    assert.equal(await abrirTela(p, await banco.bilhete(a.sessao)).entrada(), 429);
  });
  await comLimites({ conexoesPorEndereco: 2 }, async (p) => {
    const gente = await Promise.all([1, 2, 3].map(() => banco.aluno().then((id) => banco.aparelho(id))));
    const de = (i: number, ip: string) => ligarCodey(p, gente[i]!.chave, { "X-Real-IP": ip }).entrada();
    assert.deepEqual([await de(0, "9.9.9.9"), await de(1, "9.9.9.9"), await de(2, "9.9.9.9"), await de(2, "8.8.8.8")], ["aberta", "aberta", 503, "aberta"]);
  });
  await comLimites({ tentativasPorEndereco: { rajada: 3, porSegundo: 0 } }, async (p) => {
    const codigos = [];
    for (let i = 0; i < 4; i++) codigos.push(await ligarCodey(p, `fcd_${"a".repeat(43)}`).entrada());
    assert.deepEqual(codigos, [401, 401, 401, 429]);
  });
  await comLimites({ entradasPorAparelho: { rajada: 2, porSegundo: 0 } }, async (p) => {
    const a = await pessoa("Aluno", p);
    await a.codey();
    await a.codey();
    assert.equal(await ligarCodey(p, a.chave).entrada(), 429);
  });
  await comLimites({ pingMs: 200 }, async (p, eventos) => {
    const a = await pessoa("Aluno", p);
    const [codey, mudo] = [await a.codey(), await a.tela()];
    (mudo.ws as unknown as { _socket: net.Socket })._socket.pause();
    await codey.ate(() => eventos.some((e) => e.includes('"sem-resposta"')) || undefined, "cortar quem não responde ao ping");
    assert.equal(codey.aberto(), true);
  });
  await comLimites({ pingMs: 100, telaOciosaMs: 300 }, async (p) => {
    const a = await pessoa("Aluno", p);
    const [codey, tela] = [await a.codey(), await a.tela()];
    assert.equal(await tela.fim(), 4408);
    assert.equal(codey.aberto(), true);
  });
});

test("o usuário da ponte no banco não lê pessoas, senhas nem progresso, e não cria aparelho", async () => {
  const c = new pg.Client({ connectionString: banco.url });
  await c.connect();
  for (const sql of [
    `SELECT "email" FROM "users"`, `SELECT "senhaHash" FROM "users"`, `UPDATE "users" SET "situacao" = 'ATIVO'`, `SELECT * FROM "progresso_missoes"`, `SELECT * FROM "payments"`,
    `SELECT * FROM "admin_audit_logs"`, `SELECT * FROM "ponte_registros"`, `DELETE FROM "ponte_registros"`, `INSERT INTO "dispositivos" ("id") VALUES ('x')`, `UPDATE "dispositivos" SET "revogadoEm" = NULL`,
    `INSERT INTO "ponte_bilhetes" VALUES ('x', 'y', now())`, `SELECT * FROM "pareamentos"`, `CREATE TABLE x (a int)`, `DELETE FROM "sessions"`,
    `SELECT * FROM "push_subscriptions"`, `SELECT * FROM "ponte_avisos"`, `INSERT INTO "ponte_avisos" VALUES ('x', 'y', 'z', now())`, `UPDATE "sessions" SET "expiraEm" = now()`, `UPDATE "ponte_bilhetes" SET "sessaoId" = 'x'`,
    `UPDATE "dispositivos" SET "chaveHash" = 'x'`, `SET ROLE funcode`,
  ]) await assert.rejects(c.query(sql), { code: "42501" }, sql);
  // A lista inteira do que ela alcança: qualquer permissão nova aparece aqui.
  const { rows } = await c.query(`
    SELECT x FROM (
      SELECT c.relname || ' ' || p.p || CASE WHEN has_table_privilege(c.oid, p.p) THEN '' ELSE ' ' || (
        SELECT string_agg(a.attname, ',' ORDER BY a.attname) FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped AND has_column_privilege(c.oid, a.attnum, CASE WHEN p.p IN ('DELETE','TRUNCATE','TRIGGER') THEN NULL ELSE p.p END)) END AS x
      FROM pg_class c, unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER']) p(p) WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r','v','m','p')
      UNION ALL SELECT 'função ' || proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND prorettype <> 'trigger'::regtype AND has_function_privilege(oid, 'EXECUTE')
    ) t WHERE x IS NOT NULL ORDER BY x`);
  assert.deepEqual(rows.map((r) => r.x).sort(), [
    "dispositivos SELECT chaveHash,criadoEm,id,nomePc,revogadoEm,ultimoContatoEm,userId",
    "dispositivos UPDATE desligadoEm,ultimoContatoEm",
    "função ponte_avisar_pedido",
    "função ponte_registrar_passo",
    "ponte_bilhetes DELETE",
    "ponte_bilhetes SELECT",
    "ponte_registros INSERT",
    "sessions SELECT expiraEm,id,userId",
    "users SELECT id,situacao",
  ]);
  await c.end();
});

// ---------- Reinício e reconexão ----------

/** O que a L2 fará no Codey: espera crescente com sorteio, e desistir quando a chave não vale mais. */
function codeyQueVolta(chave: string) {
  let atual: Cliente;
  let vezes = 0;
  let parado = false;
  let espera = 100;
  const ligar = () => {
    atual = ligarCodey(porta, chave);
    atual.ws.on("open", () => {
      vezes += 1;
      espera = 100;
      atual.mandar(situacao("Depois da volta"));
    });
    atual.ws.on("unexpected-response", (_req, r) => (parado ||= r.statusCode === 401));
    atual.ws.on("close", () => {
      if (!parado) setTimeout(ligar, espera * (0.5 + Math.random() / 2));
      espera = Math.min(espera * 2, 2000);
    });
  };
  ligar();
  return { vezes: () => vezes, parou: () => parado, parar: () => ((parado = true), atual.ws.terminate()) };
}

test("a ponte cai sem aviso e volta: o Codey reconecta e a tela nova vê tudo de novo", async () => {
  const a = await pessoa();
  const codey = codeyQueVolta(a.chave);
  const tela = await a.tela();
  await tela.ate(() => JSON.stringify(tela.chegou).includes("Depois da volta") || undefined, "situação");
  await matarServico();
  await tela.fim();
  await esperar(500);
  await subirServico();
  for (let i = 0; i < 100 && codey.vezes() < 2; i++) await esperar(100);
  assert.equal(codey.vezes(), 2);
  const nova = await a.tela();
  await nova.ate(() => nova.chegou.some((m) => JSON.stringify(m).includes("Depois da volta")) || undefined, "situação de novo");
  nova.mandar(comando(a.aparelho));
  await nova.mensagem((m) => m.tipo === "enviado");
  // Revogado, ele tenta uma vez, recebe 401 e desiste.
  await banco.sql(`UPDATE "dispositivos" SET "revogadoEm" = now() WHERE "id" = $1`, [a.aparelho]);
  for (let i = 0; i < 50 && !codey.parou(); i++) await esperar(100);
  assert.equal(codey.parou(), true);
  codey.parar();
});

test("sair limpo: avisa com 1012, grava o desligamento e termina", async () => {
  let codey!: Cliente, tela!: Cliente, id = "";
  await comLimites({}, async (p) => {
    const a = await pessoa("Aluno", p);
    id = a.aparelho;
    [codey, tela] = [await a.codey(), await a.tela()];
  });
  assert.deepEqual([await codey.fim(), await tela.fim()], [1012, 1012]);
  assert.equal((await banco.sql(`SELECT "desligadoEm" FROM "dispositivos" WHERE "id" = $1`, [id]))[0].desligadoEm instanceof Date, true);
});

// Por último: olha tudo que os testes acima geraram.
test("chave, bilhete e conversa não aparecem no log nem em nenhuma tabela", async () => {
  const a = await pessoa();
  const [codey, tela] = [await a.codey(), await a.tela()];
  codey.mandar(fala("frase-que-nao-pode-ficar"));
  await tela.mensagem((m) => m.tipo === "do-aparelho");
  tela.mandar(comando(a.aparelho, { versao: 1, tipo: "mandar-mensagem", projeto: "Jogo", texto: "outra-frase-secreta" }));
  await codey.mensagem((m) => m.tipo === "mandar-mensagem");
  await calma();
  let tudo = log;
  for (const { t } of await banco.sql(`SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public'`)) tudo += JSON.stringify(await banco.sql(`SELECT * FROM "${t}"`));
  assert.ok(segredos.length > 20 && log.includes('"entrou"'));
  for (const s of [...segredos, "frase-que-nao-pode-ficar", "outra-frase-secreta", "segredo da Alfa", "bilhete.", "Bearer"]) assert.equal(tudo.includes(s), false, s.slice(0, 12));
});

// ---------- Aviso no celular (L3) ----------

const pedido = (id: string = randomUUID()) => ({ versao: 1, tipo: "pedido", pedido: id, acao: "rodar-comando", resumo: "Rodar: npm test" });
const inscrever = (userId: string) => banco.sql(`INSERT INTO "push_subscriptions" ("id", "userId", "endpoint", "p256dh", "auth") VALUES ($1, $2, $3, 'p', 'a')`, [randomUUID(), userId, `https://fcm.googleapis.com/x/${randomUUID()}`]);
const avisos = (userId: string) => banco.sql(`SELECT * FROM "ponte_avisos" WHERE "userId" = $1`, [userId]);
const envelhecer = (userId: string) => banco.sql(`UPDATE "ponte_avisos" SET "criadoEm" = "criadoEm" - interval '2 hours' WHERE "userId" = $1`, [userId]);
const marcados = (eventos: string[]) => eventos.filter((e) => e.includes('"e":"aviso"')).map((e) => JSON.parse(e).resultado);
const curto = { esperaAvisoMs: 80 };

test("aviso: só sem tela aberta, só para o dono, uma vez por pedido e sem o texto do pedido", async () => {
  await comLimites(curto, async (p, eventos) => {
    const ana = await pessoa("Ana", p);
    const beto = await pessoa("Beto", p);
    await inscrever(ana.id);
    await inscrever(beto.id);
    // A tela do Beto aberta não conta para a Ana.
    await beto.tela();
    const pc = await ana.codey();
    pc.mandar(situacao("Jogo", "esperando-permissao"));
    const primeiro = pedido();
    pc.mandar(primeiro);
    await pc.ate(() => marcados(eventos).length === 1, "marcar o aviso");
    // O Codey reconecta e repete o mesmo pedido: não avisa de novo.
    pc.mandar(primeiro);
    await pc.ate(() => marcados(eventos).length === 2, "tentar de novo");
    assert.deepEqual(marcados(eventos), ["marcado", "repetido"]);
    const linhas = await avisos(ana.id);
    assert.equal(linhas.length, 1);
    assert.deepEqual(Object.keys(linhas[0]).sort(), ["criadoEm", "dispositivoId", "pedido", "tratadoEm", "userId"]);
    assert.equal(linhas[0].dispositivoId, ana.aparelho);
    assert.doesNotMatch(JSON.stringify(linhas), /npm test|Jogo/);
    assert.equal((await avisos(beto.id)).length, 0);
  });
});

test("aviso: tela aberta não avisa; respondido no PC também não; fechar a última tela com pedido avisa", async () => {
  await comLimites(curto, async (p, eventos) => {
    const ana = await pessoa("Ana", p);
    await inscrever(ana.id);
    const pc = await ana.codey();
    const tela = await ana.tela();
    pc.mandar(situacao("Jogo", "esperando-permissao"));
    pc.mandar(pedido());
    await esperar(300);
    assert.deepEqual(marcados(eventos), []);
    tela.ws.close();
    await pc.ate(() => marcados(eventos).length === 1, "avisar ao fechar a tela");

    await envelhecer(ana.id);
    pc.mandar(pedido());
    pc.mandar(situacao("Jogo", "trabalhando"));
    await esperar(300);
    assert.equal(marcados(eventos).length, 1);
    pc.ws.close();
  });
});

test("aviso: quem não ativou não entra na fila; há limite por aluno; computador de outro é recusado", async () => {
  await comLimites(curto, async (p, eventos) => {
    const ana = await pessoa("Ana", p);
    const beto = await pessoa("Beto", p);
    const pc = await ana.codey();
    pc.mandar(situacao("Jogo", "esperando-permissao"));
    pc.mandar(pedido());
    await pc.ate(() => marcados(eventos).length === 1);
    await inscrever(ana.id);
    pc.mandar(pedido());
    await pc.ate(() => marcados(eventos).length === 2);
    pc.mandar(pedido());
    await pc.ate(() => marcados(eventos).length === 3);
    assert.deepEqual(marcados(eventos), ["sem-aviso", "marcado", "limite"]);

    const chamar = (u: string, d: string) => banco.sql(`SELECT "ponte_avisar_pedido"($1, $2, $3) AS r`, [u, d, randomUUID()]).then((r) => r[0].r);
    await inscrever(beto.id);
    assert.equal(await chamar(beto.id, ana.aparelho), "recusado");
    assert.equal(await chamar(beto.id, beto.aparelho), "marcado");
    // Doze na hora é o teto, mesmo espaçados.
    for (let i = 0; i < 11; i++) {
      await banco.sql(`UPDATE "ponte_avisos" SET "criadoEm" = "criadoEm" - interval '1 minute' WHERE "userId" = $1`, [beto.id]);
      assert.equal(await chamar(beto.id, beto.aparelho), "marcado");
    }
    await banco.sql(`UPDATE "ponte_avisos" SET "criadoEm" = "criadoEm" - interval '1 minute' WHERE "userId" = $1`, [beto.id]);
    assert.equal(await chamar(beto.id, beto.aparelho), "limite");
    await banco.sql(`UPDATE "users" SET "situacao" = 'SUSPENSO' WHERE "id" = $1`, [ana.id]);
    assert.equal(await chamar(ana.id, ana.aparelho), "recusado");

    // O usuário da ponte chama a função e não alcança a tabela.
    const c = new pg.Client({ connectionString: banco.url });
    await c.connect();
    await assert.rejects(c.query(`SELECT * FROM "ponte_avisos"`), /permission denied/);
    await assert.rejects(c.query(`INSERT INTO "ponte_avisos" ("userId","pedido","dispositivoId") VALUES ('a','b','c')`), /permission denied/);
    await c.end();
  });
});
