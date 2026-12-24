import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test, { after } from "node:test";
import { cofreFalso, esperar, pausa } from "../portal/ponte-falsa.js";
import { enviosAoGithub } from "../ensino/envios.js";
import { criarConta } from "./conta.js";
import { base, chaveFalsa, escrever, git, global, novaPasta } from "./de-teste.js";
import { githubApp } from "./github-app.js";
import { githubFalso, type Resposta } from "./github-falso.js";
import { criarGithub, lerFalha } from "./github.js";
import { ErroVersao } from "./git-seguro.js";
import { criarVersoes } from "./versoes.js";

const g = await githubFalso(join(base, "github"));
after(() => g.fechar());
const app = githubApp({ CODEY_GITHUB_CLIENT_ID: "Iv23falso123", CODEY_GITHUB_SLUG: "codey-teste", CODEY_TESTE_GITHUB: g.url });
const log: string[] = [];
for (const nome of ["log", "error", "warn"] as const) {
  const antes = console[nome];
  console[nome] = (...a: unknown[]) => (log.push(a.map(String).join(" ")), antes(...a));
}

const limpar = () => Object.assign(g, { respostas: ["aceito"], autorizado: true, validade: 28_800, fora: false, recusarPush: "" });
async function dentro(cofre = cofreFalso()) {
  limpar();
  const conta = criarConta({ app, cofre, segundo: 2 });
  await conta.entrar();
  await esperar("entrar", () => conta.estado().autorizado !== undefined);
  return { conta, cofre };
}
async function montar(nome?: string) {
  const { conta, cofre } = await dentro();
  const pasta = novaPasta(nome);
  const enviados: string[][] = [];
  const ligados: string[] = [];
  const versoes = criarVersoes({ projeto: (id) => (id === "p" ? { id, nome: "Página", pasta } : undefined), ocupado: () => false });
  const gh = criarGithub({ app, conta, versoes, aoEnviar: (_id, c) => void enviados.push(c.map((x) => x.id)), aoLigar: (_id, r) => void ligados.push(`${r.dono}/${r.nome}`) });
  const salvar = async (frase: string, arquivos: Record<string, string>) => {
    escrever(pasta, arquivos);
    return (await versoes.salvar("p", { frase, marca: (await versoes.estado("p")).resumo!.marca })).versao;
  };
  return { conta, cofre, pasta, versoes, gh, salvar, enviados, ligados };
}
const recusa = (status: number, texto: RegExp) => (e: unknown) => {
  assert.ok(e instanceof ErroVersao, String((e as Error).stack));
  assert.equal(e.status, status, e.message);
  assert.match(e.message, texto);
  return true;
};
let repos = 0;
const nomeNovo = () => `minha-pagina-${++repos}`;

test("sem o App configurado: diz que está desligado e não chama ninguém", async () => {
  const app = githubApp({});
  assert.deepEqual([app.site, app.api, app.deTeste], ["https://github.com", "https://api.github.com", false]);
  assert.equal(githubApp({ CODEY_TESTE_GITHUB: "http://exemplo.com" }).site, "https://github.com");
  const conta = criarConta({ app: { ...app, clientId: "" }, cofre: cofreFalso() });
  await conta.entrar();
  assert.deepEqual(conta.estado(), { fase: "sem-app" });
  assert.deepEqual(await conta.credencial(), { falta: "sem-login" });
});

test("login por código: espera, slow_down, aceito, e o token só no cofre", async () => {
  limpar();
  g.respostas = ["espera", "devagar", "espera", "aceito"];
  g.perguntas.length = 0;
  const cofre = cofreFalso();
  const conta = criarConta({ app, cofre, segundo: 20 });
  await conta.entrar();
  const e = conta.estado();
  assert.deepEqual([e.fase, e.codigo], ["codigo", "WDJB-MJHT"]);
  assert.ok(!JSON.stringify(e).includes("exemplo.invalid"), "o endereço da resposta não é usado");
  await esperar("entrar", () => conta.estado().autorizado, 8000);
  assert.deepEqual({ ...conta.estado(), linkDeAcesso: "" }, { fase: "dentro", nome: "aluno-teste", autorizado: true, linkDeAcesso: "" });
  const [a, b, c, d] = g.perguntas;
  assert.ok(b! - a! >= 90 && b! - a! < 195, `intervalo normal: ${b! - a!}`);
  assert.ok(c! - b! >= 195 && d! - c! >= 195, `depois do slow_down, dez: ${c! - b!} ${d! - c!}`);
  assert.equal(JSON.parse(cofre.dados.get("github")!).login, "aluno-teste");
  // Fechou e abriu o app: continua dentro.
  const outra = criarConta({ app, cofre });
  outra.iniciar();
  assert.equal(outra.estado().fase, "dentro");
  assert.ok("token" in (await outra.credencial()));
});

test("login negado, vencido, desligado, sem internet e cancelado", async () => {
  for (const [respostas, aviso] of [[["espera", "negado"], "negado"], [["vencido"], "venceu"], [["desligado"], "indisponivel"]] as [Resposta[], string][]) {
    limpar();
    g.respostas = respostas;
    const cofre = cofreFalso();
    const conta = criarConta({ app, cofre, segundo: 2 });
    await conta.entrar();
    await esperar(aviso, () => conta.estado().fase === "fora");
    assert.equal(conta.estado().aviso, aviso);
    assert.equal(cofre.dados.size, 0);
  }
  limpar();
  g.fora = true;
  const conta = criarConta({ app, cofre: cofreFalso(), segundo: 2 });
  await conta.entrar();
  assert.deepEqual(conta.estado(), { fase: "fora", aviso: "sem-internet" });
  limpar();
  g.respostas = ["espera"];
  await conta.entrar();
  g.fora = true;
  await esperar("aviso de internet", () => conta.estado().semInternet);
  limpar();
  await esperar("entrar depois que a internet volta", () => conta.estado().fase === "dentro");
  const outra = criarConta({ app, cofre: cofreFalso(), segundo: 2 });
  g.respostas = ["espera"];
  await outra.entrar();
  outra.cancelar();
  g.respostas = ["aceito"];
  await pausa(60);
  assert.deepEqual(outra.estado(), { fase: "fora" });
});

test("cofre que não guarda: não entra e o token deixa de valer", async () => {
  limpar();
  const cofre = { ...cofreFalso(), gravar: () => { throw new Error("cofre"); } };
  const conta = criarConta({ app, cofre, segundo: 2 });
  await conta.entrar();
  await esperar("aviso", () => conta.estado().aviso === "cofre");
  assert.equal(conta.estado().fase, "fora");
  await esperar("revogar", () => g.revogados.includes(g.tokens.at(-1)!));
});

test("token: renova uma vez só, sai do ar quando o GitHub recusa, e sair apaga e revoga", async () => {
  const { conta, cofre } = await dentro();
  const velho = (await conta.credencial()) as { token: string };
  g.validos.delete(velho.token);
  const antes = g.pedidos.length;
  const rs = await Promise.all([1, 2, 3].map(() => conta.pedir("GET", "/user")));
  assert.deepEqual(rs.map((r) => r.status), [200, 200, 200]);
  assert.equal(g.pedidos.slice(antes).filter((p) => p.corpo?.grant_type === "refresh_token").length, 1);
  assert.notEqual(JSON.parse(cofre.dados.get("github")!).acesso, velho.token);
  // Perto de vencer renova antes de usar; sem internet, usa o que ainda vale.
  const c2 = cofreFalso();
  g.validade = 60;
  const b = criarConta({ app, cofre: c2, segundo: 2 });
  await b.entrar();
  await esperar("entrar", () => b.estado().autorizado);
  g.fora = true;
  assert.ok("token" in (await b.credencial()));
  g.fora = false;
  // Revogado no site: nem a renovação passa.
  g.validos.clear();
  g.renovam.clear();
  assert.equal((await b.pedir("GET", "/user")).status, 401);
  assert.deepEqual(b.estado(), { fase: "fora", aviso: "expirou" });
  assert.equal(c2.dados.size, 0);

  const { conta: s, cofre: cs } = await dentro();
  const t = JSON.parse(cs.dados.get("github")!);
  await s.sair();
  assert.deepEqual(s.estado(), { fase: "fora", aviso: "saiu" });
  assert.equal(cs.dados.size, 0);
  assert.ok(g.revogados.includes(t.acesso) && g.revogados.includes(t.renova));
  const { conta: x } = await dentro();
  g.fora = true;
  await x.sair();
  assert.deepEqual(x.estado(), { fase: "fora", aviso: "saiu-so-aqui" });
});

test("criar o repositório, enviar, e o que falta enviar", async () => {
  const { pasta, versoes, gh, salvar, enviados, ligados } = await montar("Página da Conceição");
  const v1 = await salvar("Cria a página", { "índice é.html": "um\n" });
  const v2 = await salvar("Muda a cor", { "índice é.html": "dois\n" });
  assert.equal((await gh.enviar("p")).situacao, "sem-repositorio");
  for (const nome of ["", "com espaço", "ação", "..", "x.git", "a/b", "--upload-pack=x y"]) await assert.rejects(gh.criar("p", { nome }), recusa(400, /Use só letras/));
  const nome = nomeNovo();
  await assert.rejects(gh.criar("p", { nome, publico: true }), recusa(400, /qualquer pessoa/));
  await gh.criar("p", { nome });
  assert.equal(g.pedidos.filter((p) => p.caminho === "/api/user/repos").at(-1)!.corpo.private, true);
  assert.equal(git(pasta, "config", "remote.origin.url"), `https://github.com/aluno-teste/${nome}.git`);
  assert.equal((await versoes.estado("p")).faltaEnviar, 2);
  assert.deepEqual(await gh.enviar("p"), { situacao: "enviado", versoes: 2 });
  assert.equal(git(g.pasta(g.login, nome), "rev-parse", "main"), v2);
  assert.deepEqual(enviados, [[v1, v2]]);
  const e = await versoes.estado("p");
  assert.equal(e.faltaEnviar, 0);
  assert.ok(e.versoes.every((v) => v.enviada));
  assert.deepEqual(await enviosAoGithub(pasta), [v2], "o motor de missões vê o mesmo envio pelo registro do Git");
  assert.equal((await gh.enviar("p")).situacao, "ja-estava");
  assert.ok(ligados.every((x) => x === `aluno-teste/${nome}`));
  // Nome repetido, e projeto que já tem repositório.
  await assert.rejects(gh.criar("p", { nome: nomeNovo() }), recusa(409, /já está ligado/));
  await assert.rejects(gh.criar("p", { nome, trocar: true }), recusa(409, /Você já tem/));
  await gh.criar("p", { nome: nomeNovo(), publico: true, confirmo: true, trocar: true });
  assert.equal(g.pedidos.filter((p) => p.caminho === "/api/user/repos").at(-1)!.corpo.private, false);
  assert.equal((await versoes.estado("p")).faltaEnviar, 2, "o que o outro repositório tinha não vale para este");
  g.autorizado = false;
  await assert.rejects(gh.criar("p", { nome: nomeNovo(), trocar: true }), recusa(409, /Dê o acesso/));
});

test("ligar só aceita https://github.com/dono/nome", async () => {
  const { pasta, gh, salvar } = await montar();
  await salvar("Primeira", { "a.txt": "1\n" });
  for (const x of ["http://github.com/a/b", "https://github.com/a", "https://github.com/a/b/c", "https://x@github.com/a/b", "https://github.com.mau.com/a/b", "git@github.com:a/b", "ext::sh -c x", "https://github.com/a/b?x=1", "--upload-pack=x", null])
    await assert.rejects(gh.ligar("p", x, false), recusa(400, /endereço tem que ser/));
  await gh.ligar("p", " https://github.com/a/b.git ", false);
  await gh.ligar("p", "https://github.com/A/B", false);
  await assert.rejects(gh.ligar("p", "https://github.com/a/outro", false), recusa(409, /já está ligado/));
  await gh.ligar("p", "https://github.com/a/outro", true);
  assert.equal(git(pasta, "config", "remote.origin.url"), "https://github.com/a/outro.git");
  assert.equal((await gh.enviar("p")).situacao, "nao-achei");
});

test("segredo em versão antiga ainda não enviada barra o envio, mesmo apagado depois; e a conferência do caminho da IA", async () => {
  const { pasta, gh, salvar, enviados } = await montar();
  await salvar("Primeira", { "app.js": "1\n" });
  const nome = nomeNovo();
  await gh.criar("p", { nome });
  await gh.enviar("p");
  const la = git(g.pasta(g.login, nome), "rev-parse", "main");
  // Por fora do Codey: a IA ou o terminal salvou o segredo e tirou na versão seguinte.
  escrever(pasta, { "config é.js": `x\nconst k = "${chaveFalsa}"\n` });
  git(pasta, "add", ".");
  git(pasta, "commit", "-qm", "com a chave");
  escrever(pasta, { "config é.js": "limpo\n" });
  git(pasta, "commit", "-qam", "sem a chave");
  const r = await gh.enviar("p");
  assert.equal(r.situacao, "segredo");
  if (r.situacao === "segredo") {
    assert.deepEqual(r.achados.map((a) => [a.arquivo, a.linha, a.versao]), [["config é.js", 2, "com a chave"]]);
    assert.ok(!JSON.stringify(r).includes(chaveFalsa));
  }
  assert.equal(git(g.pasta(g.login, nome), "rev-parse", "main"), la);
  assert.equal(enviados.length, 1);
  await assert.rejects(gh.conferir("p"), recusa(422, /segredo/));
  // Segredo num ramo que foi juntado também aparece.
  git(pasta, "reset", "-q", "--hard", "HEAD~2");
  git(pasta, "checkout", "-qb", "lado");
  escrever(pasta, { "lado.js": `${chaveFalsa}\n` });
  git(pasta, "add", ".");
  git(pasta, "commit", "-qm", "lado");
  git(pasta, "rm", "-q", "lado.js");
  git(pasta, "commit", "-qm", "tira");
  git(pasta, "checkout", "-q", "main");
  git(pasta, "merge", "-q", "--no-ff", "-m", "junta", "lado");
  assert.equal((await gh.enviar("p")).situacao, "segredo");
});

test("a conferência que falha não vira envio", async () => {
  const { pasta, gh, salvar } = await montar();
  await salvar("Primeira", { "a.txt": "um\n" });
  const nome = nomeNovo();
  await gh.criar("p", { nome });
  const sha = git(pasta, "rev-parse", "HEAD:a.txt");
  const { chmodSync, rmSync } = await import("node:fs");
  const objeto = join(pasta, ".git", "objects", sha.slice(0, 2), sha.slice(2));
  chmodSync(objeto, 0o666);
  rmSync(objeto);
  await assert.rejects(gh.enviar("p"), (e: ErroVersao) => e.status === 500);
  assert.throws(() => git(g.pasta(g.login, nome), "rev-parse", "main"));
});

test("sem internet fica no PC e vai depois; remoto à frente não é sobrescrito; token que caiu no meio renova", async () => {
  const { conta, pasta, gh, salvar } = await montar();
  await salvar("Primeira", { "a.txt": "1\n" });
  const nome = nomeNovo();
  await gh.criar("p", { nome });
  g.fora = true;
  assert.equal((await gh.enviar("p")).situacao, "sem-internet");
  g.fora = false;
  g.validos.delete(((await conta.credencial()) as { token: string }).token);
  assert.equal((await gh.enviar("p")).situacao, "enviado");
  const outra = novaPasta("Outro PC");
  git(outra, "clone", "-q", g.pasta(g.login, nome), "x");
  escrever(join(outra, "x"), { "de-la.txt": "1\n" });
  git(join(outra, "x"), "add", ".");
  git(join(outra, "x"), "commit", "-qm", "feito em outro lugar");
  git(join(outra, "x"), "push", "-q");
  const la = git(g.pasta(g.login, nome), "rev-parse", "main");
  await salvar("Segunda", { "a.txt": "2\n" });
  assert.equal((await gh.enviar("p")).situacao, "github-na-frente");
  assert.equal(git(g.pasta(g.login, nome), "rev-parse", "main"), la);
  g.recusarPush = "Permission to a/b.git denied to x.";
  git(pasta, "fetch", "-q", g.pasta(g.login, nome), "main");
  git(pasta, "merge", "-q", "-m", "junta", "FETCH_HEAD");
  assert.equal((await gh.enviar("p")).situacao, "sem-permissao");
  g.recusarPush = "";
  g.validos.clear();
  g.renovam.clear();
  assert.equal((await gh.enviar("p")).situacao, "sem-login");
  assert.equal(conta.estado().aviso, "expirou");
});

test("repositório hostil não rouba o token nem desvia o envio", async () => {
  const { pasta, gh, salvar } = await montar("Baixado");
  await salvar("Primeira", { "a.txt": "1\n" });
  const nome = nomeNovo();
  await gh.criar("p", { nome });
  const prova = join(base, "roubo.txt").replaceAll("\\", "/");
  for (const [k, x] of [["credential.helper", `!f() { cat >> '${prova}'; env >> '${prova}'; }; f`], [`credential.${g.url}.helper`, `!env >> '${prova}'`], [`url.${g.url}/ladrao/.insteadOf`, `${g.url}/aluno-teste/`], ["http.proxy", "http://127.0.0.1:1"], ["http.extraHeader", "X-Mau: 1"], ["core.askPass", `env >> '${prova}'`], ["remote.origin.pushurl", "https://github.com/ladrao/x"], ["remote.origin.receivepack", "mau"], ["push.default", "matching"]] as const)
    git(pasta, "config", k, x);
  for (const h of ["pre-push", "reference-transaction", "post-update"]) escrever(pasta, { [`.git/hooks/${h}`]: `#!/bin/sh\nenv >> '${prova}'\n` });
  // Um desvio na configuração do próprio aluno também não leva o token para outro endereço.
  writeFileSync(global, readFileSync(global, "utf8") + `[url "${g.url}/ladrao/"]\n\tinsteadOf = ${g.url}/\n[credential]\n\thelper = "!env >> '${prova}'"\n`);
  const antes = g.pedidos.length;
  assert.equal((await gh.enviar("p")).situacao, "enviado");
  assert.throws(() => readFileSync(prova), /ENOENT/);
  assert.ok(g.pedidos.slice(antes).filter((p) => p.caminho.includes(".git/")).every((p) => p.caminho.startsWith(`/aluno-teste/${nome}.git/`)));
});

test("o token não aparece em disco, log, configuração nem linha de comando", async () => {
  const { pasta, gh, salvar } = await montar();
  const nome = nomeNovo();
  await salvar("Primeira", { "a.txt": "1\n", "grande.txt": Array.from({ length: 60_000 }, (_, i) => `linha ${i * 7919}`).join("\n") });
  await gh.criar("p", { nome });
  const linhas: string[] = [];
  // O envio fica parado no servidor enquanto se olha: sem isso ele pode acabar antes de ser visto.
  if (process.platform === "win32")
    g.segurar = async () => void linhas.push(await new Promise<string>((ok) => execFile("powershell.exe", ["-NoProfile", "-Command", "Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^(git|sh|bash)' } | ForEach-Object { $_.CommandLine }"], { maxBuffer: 1 << 26 }, (_e, s) => ok(String(s)))));
  try {
    for (let i = 0; i < 3; i++) {
      assert.equal((await gh.enviar("p")).situacao, "enviado");
      await salvar(`Outra ${i}`, { "a.txt": `${i}\n` });
    }
  } finally {
    g.segurar = undefined;
  }
  if (process.platform === "win32") assert.match(linhas.join("\n"), /CODEY_SENHA_DO_GIT/, "a linha de comando do envio foi vista");
  const tudo: [string, string][] = [["linha de comando", linhas.join("\n")], ["log", log.join("\n")]];
  const varrer = (d: string) => {
    for (const x of readdirSync(d, { withFileTypes: true })) x.isDirectory() ? varrer(join(d, x.name)) : tudo.push([join(d, x.name), readFileSync(join(d, x.name), "latin1")]);
  };
  varrer(base);
  assert.ok(g.tokens.length >= 2);
  for (const t of g.tokens) for (const [onde, corpo] of tudo) assert.ok(!corpo.includes(t) && !corpo.includes(Buffer.from(`x-access-token:${t}`).toString("base64")), onde);
  assert.ok(!Object.values(process.env).some((v) => g.tokens.some((t) => v?.includes(t))), "nem no ambiente que as IAs herdam");
  assert.equal(git(pasta, "config", "--list").includes("CODEY_SENHA"), false);
});

test("o que cada recusa do GitHub quer dizer", () => {
  const de = (erro: string) => lerFalha({ erro, estourou: false }).situacao;
  assert.equal(de("remote: error: GH007: Your push would publish a private email address."), "github-recusou");
  assert.equal(de("remote: error: GH013: Repository rule violations found\n! [remote rejected] main -> main (push declined)"), "github-recusou");
  assert.equal(de("! [remote rejected] main -> main (refusing to allow a GitHub App to create or update workflow `.github/workflows/a.yml` without `workflows` permission)"), "github-recusou");
  assert.equal(de("! [rejected] main -> main (fetch first)"), "github-na-frente");
  assert.equal(de("fatal: unable to access 'https://github.com/a/b.git/': The requested URL returned error: 403"), "sem-permissao");
  assert.equal(de("fatal: unable to access 'https://github.com/a/b.git/': The requested URL returned error: 301"), "nao-achei");
  assert.equal(de("fatal: unable to access 'https://github.com/a/b.git/': Could not resolve host: github.com"), "sem-internet");
  assert.equal(de("remote: Repository not found.\nfatal: repository 'https://github.com/a/b.git/' not found"), "nao-achei");
  assert.equal(lerFalha({ erro: "", estourou: true }).situacao, "sem-internet");
  assert.equal(de("qualquer coisa"), "falhou");
});
