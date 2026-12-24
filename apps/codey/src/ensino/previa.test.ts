// A prévia: o código do projeto é não confiável. Cada proteção tem o seu teste.
import assert from "node:assert/strict";
import { linkSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { homedir, networkInterfaces, tmpdir } from "node:os";
import { dirname, join, parse } from "node:path";
import { connect } from "node:net";
import { after, before, test } from "node:test";
import { listarArquivos } from "./arquivos.js";
import { abrirPrevia, pastaGrandeDemais, prepararHtml } from "./previa.js";
import { cabecalhosDoPainel } from "../origem.js";

const base = mkdtempSync(join(tmpdir(), "previa-"));
const pasta = join(base, "projeto");
const fora = join(base, "fora");
const PAINEL = ["http://127.0.0.1:4780", "http://localhost:4780"];
let previa: Awaited<ReturnType<typeof abrirPrevia>>;
let endereco = "";

before(async () => {
  for (const d of [pasta, fora, join(pasta, ".git"), join(pasta, "sub")]) mkdirSync(d, { recursive: true });
  const escrever = (nome: string, texto = "x") => writeFileSync(join(pasta, ...nome.split("/")), texto);
  escrever("index.html", '<!doctype html><html><head><script src="jogo.js"></script></head><body>oi</body></html>');
  for (const n of ["jogo.js", ".env", ".git/config", "credentials.json", "client_secret_1.json", "chave.pem", "sub/index.html"]) escrever(n);
  writeFileSync(join(fora, "segredo.txt"), "de fora");
  symlinkSync(fora, join(pasta, "atalho"), "junction");
  symlinkSync(join(pasta, ".git"), join(pasta, "historico"), "junction");
  linkSync(join(fora, "segredo.txt"), join(pasta, "colado.txt"));
  previa = await abrirPrevia({ pasta: (id) => (id === "a" ? pasta : id === "casa" ? homedir() : undefined), painel: PAINEL });
  endereco = previa.endereco("a");
});
after(async () => {
  await previa.fechar();
  rmSync(base, { recursive: true, force: true, maxRetries: 5 });
});

/** Pedido cru: caminho e cabeçalhos vão como estão, sem o fetch arrumar nada. */
const pedir = (caminho: string, extra: { metodo?: string; host?: string; origin?: string } = {}) =>
  new Promise<{ status: number; corpo: string; h: Record<string, string> }>((ok, falhou) => {
    const u = new URL(previa.origem);
    const r = request({ host: "127.0.0.1", port: u.port, path: caminho, method: extra.metodo ?? "GET", headers: { Host: extra.host ?? u.host, ...(extra.origin && { Origin: extra.origin }) } }, (res) => {
      let corpo = "";
      res.on("data", (d) => (corpo += d));
      res.on("end", () => ok({ status: res.statusCode!, corpo, h: res.headers as Record<string, string> }));
    });
    r.on("error", falhou);
    r.end();
  });
const segredo = () => new URL(endereco).pathname.split("/")[1];
const no = (caminho: string) => pedir(`/${segredo()}/${caminho}`);

test("serve o projeto, só em 127.0.0.1 e numa porta própria", async () => {
  assert.equal((previa.servidor.address() as { address: string }).address, "127.0.0.1");
  assert.notEqual(new URL(previa.origem).port, "4780");
  const r = await no("");
  assert.equal(r.status, 200);
  assert.match(r.corpo, /__codey\.js/);
  assert.match(r.corpo, /<script crossorigin="anonymous" src="jogo\.js">/);
  assert.equal((await no("jogo.js")).status, 200);
  assert.match((await no("sub/")).corpo, /x$/);
  assert.match((await no("__codey.js")).corpo, /localStorage/);
});

test("outro computador não abre", async () => {
  const deFora = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i!.address);
  for (const ip of deFora) {
    const abriu = await new Promise<boolean>((ok) => {
      const s = connect({ host: ip, port: Number(new URL(previa.origem).port), timeout: 1000 }, () => (s.destroy(), ok(true)));
      s.on("error", () => ok(false));
      s.on("timeout", () => (s.destroy(), ok(false)));
    });
    assert.equal(abriu, false, ip);
  }
});

test("sem o segredo, com domínio trocado ou tentando escrever, não abre", async () => {
  for (const c of ["/", "/index.html", "/abc/index.html", `/${segredo().slice(0, -1)}/index.html`]) assert.equal((await pedir(c)).status, 404, c);
  const porta = new URL(previa.origem).port;
  for (const host of ["ataque.example", `ataque.example:${porta}`, `localhost:${porta}`, "127.0.0.1"]) assert.equal((await pedir(`/${segredo()}/`, { host })).status, 403, host);
  for (const metodo of ["POST", "PUT", "DELETE", "OPTIONS"]) assert.equal((await pedir(`/${segredo()}/jogo.js`, { metodo })).status, 405, metodo);
  assert.notEqual(previa.endereco("b"), endereco, "cada projeto com o seu");
});

test("não serve oculto, segredo, nada de fora da pasta nem atalho", async () => {
  for (const c of [
    ".env", ".git/config", "%2egit/config", "GIT~1/config", "ENV~1", "credentials.json", "client_secret_1.json", "chave.pem",
    "../fora/segredo.txt", "%2e%2e/fora/segredo.txt", "..%2ffora%2fsegredo.txt", "..%5cfora%5csegredo.txt", "sub/%2e%2e/.env",
    "atalho/segredo.txt", "historico/config", "colado.txt", "jogo.js%00.html", "jogo.js::$DATA", ".env.", "%E0%A4%A", "con.txt",
  ]) assert.equal((await no(c)).status, 404, c);
  const lista = await listarArquivos(pasta);
  assert.deepEqual(lista, ["index.html", "jogo.js", "sub/index.html"]);
});

test("a pasta do usuário, o disco inteiro e os dados do Codey não viram site", async () => {
  assert.equal((await pedir(new URL(previa.endereco("casa")).pathname)).status, 404);
  for (const p of [parse(base).root, homedir(), dirname(homedir())]) assert.equal(pastaGrandeDemais(p), true, p);
  assert.equal(pastaGrandeDemais(base, [join(base, "projeto", "dados")]), true);
  assert.equal(pastaGrandeDemais(pasta, [fora]), false);
});

test("a página fica isolada: sandbox, sem acesso a http:, e só o painel a coloca num iframe", async () => {
  const r = await no("");
  const csp = Object.fromEntries(r.h["content-security-policy"].split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1)]));
  assert.deepEqual(csp.sandbox, ["allow-scripts", "allow-forms"], "sem allow-same-origin, popups nem navegar o de fora");
  assert.deepEqual(csp["frame-ancestors"], PAINEL);
  for (const d of ["default-src", "script-src", "style-src", "connect-src", "form-action", "base-uri"]) {
    assert.ok(!csp[d].some((x) => ["http:", "ws:", "*", "'self'"].includes(x) || /:4780/.test(x)), d);
    assert.ok(csp[d].every((x) => !x.startsWith("http://") || x === endereco), d);
  }
  assert.equal(r.h["access-control-allow-origin"], "null");
  assert.equal(r.h["referrer-policy"], "no-referrer");
  assert.equal(r.h["cache-control"], "no-store");
  assert.equal(r.h["x-content-type-options"], "nosniff");
  assert.equal(r.h["set-cookie"], undefined);
});

test("o painel só deixa o iframe ir para a prévia", () => {
  assert.match(cabecalhosDoPainel(previa.origem)["Content-Security-Policy"], new RegExp(`frame-src ${previa.origem}(;|$)`));
  assert.match(cabecalhosDoPainel()["Content-Security-Policy"], /frame-src 'none'/);
});

test("a ponte entra antes dos scripts, sem mudar o número das linhas", () => {
  const html = '\ufeff<!doctype html>\n<script\n src="a.js"></script>';
  const saida = prepararHtml(html, "abc");
  assert.equal(saida.split("\n").length, 3);
  assert.ok(saida.indexOf("/abc/__codey.js") < saida.indexOf("a.js"));
});
