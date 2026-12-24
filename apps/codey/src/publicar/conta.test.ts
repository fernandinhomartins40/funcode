import assert from "node:assert/strict";
import { after, afterEach, beforeEach, test } from "node:test";
import { cofreFalso } from "../portal/ponte-falsa.js";
import { ErroVersao } from "../versoes/git-seguro.js";
import { cloudflareApp, CRIAR_TOKEN } from "./cloudflare-app.js";
import { cloudflareFalsa, CONTA, OUTRA, type CloudflareFalsa } from "./cloudflare-falsa.js";
import { criarNuvem, lerToken, type Nuvem } from "./conta.js";

let f: CloudflareFalsa;
const abertas: Nuvem[] = [];
const log: string[] = [];
beforeEach(async () => void (f = await cloudflareFalsa()));
afterEach(async () => {
  for (const n of abertas.splice(0)) n.encerrar();
  await f.fechar();
});
after(() => assert.ok(!log.join("\n").match(/cf(ut|oat|ort)_|TEXTO-CRU/), "nada do acesso nem da resposta no log"));
const nova = (cofre = cofreFalso(), comSite = false) => {
  const app = cloudflareApp(4780, { CODEY_TESTE_CLOUDFLARE: f.url, ...(comSite && { CODEY_CLOUDFLARE_CLIENT_ID: "cliente-de-teste", CODEY_CLOUDFLARE_ESCOPOS: "pages.write" }) });
  const n = criarNuvem({ app, cofre, registrar: (t) => log.push(t) });
  abertas.push(n);
  return { n, cofre, app };
};
const recusa = (p: Promise<unknown>, re: RegExp) => assert.rejects(p, (e) => e instanceof ErroVersao && re.test(e.message) && !e.message.includes("TEXTO-CRU"));

test("endereços fixos: a troca é só para este computador", () => {
  for (const mau of ["https://mal.example", "http://127.0.0.1.mal.example:80", "http://10.0.0.1:80", "http://127.0.0.1:80/x"]) {
    const a = cloudflareApp(4780, { CODEY_TESTE_CLOUDFLARE: mau });
    assert.deepEqual([a.api, a.login, a.teste], ["https://api.cloudflare.com/client/v4", "https://dash.cloudflare.com/oauth2", undefined]);
  }
  assert.equal(cloudflareApp(4780, {}).clientId, "", "sem cadastro, só o token");
  const u = new URL(CRIAR_TOKEN);
  assert.equal(u.origin, "https://dash.cloudflare.com");
  assert.deepEqual(JSON.parse(u.searchParams.get("permissionGroupKeys")!), [{ key: "page", type: "edit" }]);
});

test("o que não é token é recusado sem sair do computador, e a chave global com o motivo", async () => {
  const { n } = nova();
  for (const [x, re] of [
    ["", /Cole o token/], [undefined, /Cole o token/], ["abc", /não parece/], [`${f.token}\nX-Outro: 1`, /não parece/], ["x".repeat(39), /não parece/],
    [["cfk", "a".repeat(40)].join("_"), /chave global/], ["0123456789abcdef".repeat(3).slice(0, 37), /chave global/], [["cfoat", "a".repeat(40)].join("_"), /outro programa/],
  ] as const) await recusa(n.colar(x), re);
  assert.equal(f.pedidos.length, 0);
  assert.equal(lerToken(` ${"aB3_-".repeat(8)} `), "aB3_-".repeat(8), "o formato antigo, de 40, ainda vale");
});

test("token bom: confere, guarda só no cofre, volta ao abrir e sair apaga", async () => {
  const { n, cofre } = nova();
  await n.colar(f.token);
  assert.deepEqual([n.estado().fase, n.estado().nome, n.estado().porToken], ["dentro", "Conta da Ana", true]);
  assert.ok(!JSON.stringify(n.estado()).includes(f.token), "a tela não recebe o token");
  assert.ok(cofre.dados.get("cloudflare")!.includes(f.token));
  assert.ok(f.pedidos.every((p) => p.autorizacao === `Bearer ${f.token}` && !p.caminho.includes(f.token)));
  const outra = nova(cofre).n;
  outra.iniciar();
  assert.equal(outra.estado().fase, "dentro");
  await outra.sair();
  assert.deepEqual([outra.estado().fase, outra.estado().aviso, cofre.dados.size], ["fora", "saiu-so-aqui", 0], "a tela explica como cancelar o token na Cloudflare");
});

test("token que a Cloudflare recusa, sem permissão ou sem internet: não guarda e diz o que fazer", async () => {
  const { n, cofre } = nova();
  await recusa(n.colar(["cfut", "z".repeat(48)].join("_")), /não aceitou este token/);
  f.situacao = "expired";
  await recusa(n.colar(f.token), /não aceitou este token/);
  f.situacao = "active";
  f.permissao = false;
  await recusa(n.colar(f.token), /não tem a permissão certa/);
  f.permissao = true;
  f.fora = true;
  await recusa(n.colar(f.token), /Confira a internet/);
  f.fora = false;
  f.falhar.push({ rota: /GET .*\/accounts$/, status: 503, vezes: 1 });
  await recusa(n.colar(f.token), /Espere alguns minutos/);
  assert.deepEqual([n.estado().fase, cofre.dados.size], ["fora", 0]);
});

test("mais de uma conta: o aluno escolhe; conta de fora da lista não entra", async () => {
  f.contas.push({ id: OUTRA, name: "Loja  do\nBeto" });
  const { n, cofre } = nova();
  await n.colar(f.token);
  assert.deepEqual([n.estado().fase, n.estado().contas], ["escolher", [{ id: CONTA, nome: "Conta da Ana" }, { id: OUTRA, nome: "Loja do Beto" }]]);
  assert.equal(cofre.dados.size, 0, "antes da escolha nada fica guardado");
  await recusa(n.escolher("c".repeat(32)), /da lista/);
  await n.escolher(OUTRA);
  assert.equal(n.estado().nome, "Loja do Beto");
});

test("token que não mostra as contas: vale o código da conta colado, se abrir o Pages dela", async () => {
  f.listaContas = false;
  const { n } = nova();
  await n.colar(f.token);
  assert.deepEqual([n.estado().fase, n.estado().contas], ["escolher", []]);
  await recusa(n.escolher("conta da ana"), /32 letras e números/);
  await recusa(n.escolher("c".repeat(32)), /permissão/);
  assert.equal(n.estado().fase, "escolher");
  await n.escolher(CONTA);
  assert.equal(n.estado().fase, "dentro");
});

test("cofre que não guarda: não entra e avisa", async () => {
  const cofre = { ...cofreFalso(), gravar: () => { throw new Error("cofre fechado"); } };
  const { n } = nova(cofre as ReturnType<typeof cofreFalso>);
  await n.colar(f.token);
  assert.deepEqual([n.estado().fase, n.estado().aviso], ["fora", "cofre"]);
});

test("recusa no uso: token morto sai do cofre; sem permissão ou sem internet, fica", async () => {
  const { n, cofre } = nova();
  await n.colar(f.token);
  assert.equal(await n.recusado(), "sem-permissao");
  f.fora = true;
  assert.equal(await n.recusado(), "sem-internet");
  assert.equal(cofre.dados.size, 1);
  f.fora = false;
  f.situacao = "disabled";
  assert.equal(await n.recusado(), "sem-login");
  assert.deepEqual([n.estado().aviso, cofre.dados.size], ["expirou", 0]);
});

/** O navegador do aluno: abre a página da Cloudflare e volta com o que ela mandou. */
const navegar = async (link: string) => Object.fromEntries(new URL((await fetch(link, { redirect: "manual" })).headers.get("location")!).searchParams);

test("login pelo site: só com o cadastro, com prova e estado de uma vez só", async () => {
  const sem = nova().n;
  sem.irAoSite();
  assert.deepEqual([sem.estado().fase, sem.estado().peloSite], ["fora", false]);
  const { n, cofre, app } = nova(undefined, true);
  n.irAoSite();
  const link = new URL(n.estado().autorizar!);
  assert.deepEqual([link.searchParams.get("redirect_uri"), link.searchParams.get("code_challenge_method"), app.volta], ["http://127.0.0.1:4780/cloudflare/volta", "S256", "http://127.0.0.1:4780/cloudflare/volta"]);
  const volta = await navegar(link.href);
  assert.equal(await n.voltou({ ...volta, state: "outro" }), false, "retorno que não é desta ida não vale nem atrapalha");
  assert.equal(await n.voltou({ code: volta.code }), false);
  assert.equal(await n.voltou(volta), true);
  assert.deepEqual([n.estado().fase, n.estado().porToken], ["dentro", false]);
  assert.equal(await n.voltou(volta), false);
  await n.sair();
  assert.deepEqual([n.estado().aviso, cofre.dados.size, f.revogados.length], ["saiu", 0, 1]);
});

test("login pelo site: negar volta para fora, e o acesso que vence é renovado uma vez para todos", async () => {
  const cofre = cofreFalso();
  const { n } = nova(cofre, true);
  f.autorizar = "negado";
  n.irAoSite();
  assert.equal(await n.voltou(await navegar(n.estado().autorizar!)), false);
  assert.deepEqual([n.estado().fase, n.estado().aviso], ["fora", "negado"]);
  f.autorizar = "aceito";
  n.irAoSite();
  await n.voltou(await navegar(n.estado().autorizar!));
  const g = JSON.parse(cofre.dados.get("cloudflare")!);
  cofre.dados.set("cloudflare", JSON.stringify({ ...g, expira: Date.now() + 1000 }));
  const de = nova(cofre, true).n;
  de.iniciar();
  const antes = f.pedidos.length;
  const [a, b] = await Promise.all([de.acesso(), de.acesso()]);
  assert.ok("token" in a && "token" in b && a.token === b.token && a.token !== g.acesso);
  assert.equal(f.pedidos.length - antes, 1);
});
