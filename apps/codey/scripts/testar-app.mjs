// Prova que o Codey empacotado funciona num computador sem nada. Usado pelo workflow do instalador.
//   node scripts/testar-app.mjs release/win-unpacked             abre o app já montado, com um usuário de teste
//   node scripts/testar-app.mjs "release/Codey Setup 0.1.0.exe"  instala, abre e desinstala: SÓ no GitHub, nunca no seu PC
// Nenhuma conta é usada: das IAs, só `--version`.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import WebSocket from "ws";

const alvo = resolve(process.argv[2] ?? "release/win-unpacked");
const versao = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const temp = mkdtempSync(join(tmpdir(), "codey-teste-"));
const PORTA = Number(process.env.CODEY_PORTA ?? 4780);
const INSPETOR = 9339;
const ORIGEM = `http://127.0.0.1:${PORTA}`;
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
const ps = (comando) => execFileSync("powershell.exe", ["-NoProfile", "-Command", comando], { encoding: "utf8" }).trim();
const lista = (comando) => [JSON.parse(ps(`ConvertTo-Json -Compress -InputObject @(${comando})`) || "[]")].flat();
const ok = (texto) => console.log(`  certo: ${texto}`);
async function ate(oQue, f, ms = 90_000) {
  for (const fim = Date.now() + ms; Date.now() < fim; await dormir(500)) {
    const r = await f().catch(() => undefined);
    if (r) return r;
  }
  throw new Error(`Não aconteceu a tempo: ${oQue}`);
}
const tamanho = (pasta) => readdirSync(pasta, { withFileTypes: true, recursive: true }).reduce((s, e) => s + (e.isFile() ? statSync(join(e.parentPath, e.name)).size : 0), 0);
const mb = (n) => `${(n / 1e6).toFixed(1)} MB`;

/** Pedido cru, para poder mentir no Host e no Origin. */
const pedir = (caminho, { metodo = "GET", cabecalhos = {}, corpo } = {}) =>
  new Promise((certo, errado) => {
    const r = http.request({ host: "127.0.0.1", port: PORTA, path: caminho, method: metodo, headers: { ...(corpo && { "content-type": "application/json" }), ...cabecalhos } }, (res) => {
      let texto = "";
      res.on("data", (d) => (texto += d)).on("end", () => certo({ status: res.statusCode, texto, cabecalhos: res.headers }));
    });
    r.on("error", errado).end(corpo);
  });
const socket = (caminho, origin) =>
  new Promise((certo) => {
    const s = new WebSocket(`ws://127.0.0.1:${PORTA}${caminho}`, { origin });
    s.on("open", () => (s.close(), certo("abriu"))).on("error", () => certo("recusado"));
  });

/** Roda um código dentro do processo principal do app. É assim que o teste usa o mesmo caminho do "Sair" da bandeja. */
async function noApp(codigo) {
  const [alvo] = await (await fetch(`http://127.0.0.1:${INSPETOR}/json/list`)).json();
  const s = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((certo, errado) => s.on("open", certo).on("error", errado));
  const expression = `(() => { const electron = process.getBuiltinModule("node:module").createRequire(process.execPath)("electron"); return ${codigo}; })()`;
  const r = await new Promise((certo) => {
    s.on("message", (m) => certo(JSON.parse(String(m)).result));
    s.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression, returnByValue: true } }));
  });
  s.close();
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "falhou no app");
  return r.result.value;
}

async function testarApp(pasta, env, dados) {
  const ias = join(pasta, "resources", "app.asar.unpacked", "node_modules");
  const semConta = { ...env, CLAUDE_CONFIG_DIR: join(temp, "claude"), CODEX_HOME: join(temp, "codex") };
  mkdirSync(semConta.CODEX_HOME, { recursive: true });
  for (const [ia, exe] of [["Claude", "@anthropic-ai/claude-agent-sdk-win32-x64/claude.exe"], ["Codex", "@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe"]]) {
    const v = execFileSync(join(ias, exe), ["--version"], { encoding: "utf8", env: semConta, timeout: 60_000 }).trim();
    assert.match(v, /\d+\.\d+/, ia);
    ok(`${ia} embutido responde: ${v}`);
  }

  const exe = join(pasta, "codey.exe");
  const app = spawn(exe, [`--inspect=127.0.0.1:${INSPETOR}`, "--diagnostico"], { env, stdio: ["ignore", "pipe", "pipe"] });
  let saida = "";
  app.stdout.on("data", (d) => (saida += d));
  app.stderr.on("data", (d) => (saida += d));
  const familia = () => lista(`Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith('${pasta.replaceAll("'", "''")}', 'OrdinalIgnoreCase') } | ForEach-Object { $_.ProcessId }`);
  try {
    const estado = JSON.parse((await ate("o servidor responder", async () => { const r = await pedir("/api/estado"); return r.status === 200 && r; })).texto);
    assert.deepEqual([estado.perfis, estado.projetos], [[], []], "o app novo já tem conta ou projeto");
    ok("sobe sem nenhuma conta e nenhum projeto");
    assert.equal(JSON.parse((await pedir("/api/portal")).texto).fase, "fora");
    ok("sem ligação com o portal até o aluno pedir");

    const titulo = await ate("a janela aparecer", async () => ps(`(Get-Process -Id ${app.pid}).MainWindowTitle`));
    assert.equal(titulo, "Codey");
    assert.match(await ate("a tela montar", async () => { const t = await noApp(`electron.webContents.getAllWebContents()[0].executeJavaScript("0") && electron.BrowserWindow.getAllWindows().map((j) => j.getTitle() + " " + j.isVisible() + " " + j.webContents.getURL()).join()`); return t.includes("true") && t; }), new RegExp(`^Codey true ${ORIGEM}`));
    ok("janela visível, com o título Codey, no painel local");

    const portas = lista(`$ids = @(${familia().join(",")}); Get-NetTCPConnection -State Listen | Where-Object { $ids -contains $_.OwningProcess } | ForEach-Object { "$($_.LocalAddress):$($_.LocalPort)" }`);
    assert.deepEqual([...new Set(portas)].sort(), [`127.0.0.1:${PORTA}`, `127.0.0.1:${INSPETOR}`].sort(), "escuta fora do combinado");
    ok(`escuta só em 127.0.0.1:${PORTA} (mais o inspetor deste teste)`);

    const criar = { metodo: "POST", corpo: "{}" };
    for (const [nome, caminho, op] of [
      ["Host de outro site (DNS rebinding)", "/api/estado", { cabecalhos: { host: `exemplo.com:${PORTA}` } }],
      ["POST vindo de outro site", "/api/projetos", { ...criar, cabecalhos: { origin: "https://exemplo.com" } }],
      ["POST de página sem origem", "/api/projetos", { ...criar, cabecalhos: { origin: "null" } }],
      ["GET da API vindo de outro site", "/api/estado", { cabecalhos: { "sec-fetch-site": "cross-site" } }],
    ])
      assert.equal((await pedir(caminho, op)).status, 403, nome);
    for (const c of ["/ws", "/ws-voz"]) assert.equal(await socket(c, "https://exemplo.com"), "recusado", c);
    for (const c of ["/..%2f..%2fpackage.json", "/%2e%2e/%2e%2e/config/perfis.json", "/..%5c..%5cpackage.json"]) assert.doesNotMatch((await pedir(c)).texto, /"productName"|"perfis"/, c);
    const pagina = await pedir("/");
    assert.match(pagina.cabecalhos["content-security-policy"], /frame-ancestors 'none'/);
    ok("recusa Host falso, outro site, WebSocket alheio e caminho para fora da pasta");
    assert.equal(await ate("a tela desenhar", async () => noApp(`electron.webContents.getAllWebContents().filter((w) => w.getURL().startsWith("${ORIGEM}")).length`)), 1);

    await ate("o diagnóstico", async () => /sherpa-onnx-node/.test(saida));
    assert.match(saida, /OfflineRecognizer: function/, "o motor da voz não carregou");
    ok("motor de voz carrega fora do asar");
    assert.ok(existsSync(join(dados, "config", "projetos.json")), "a pasta de dados não foi criada");

    await noApp("void setTimeout(() => electron.app.quit(), 200)");
    await ate("o app fechar", async () => app.exitCode !== null, 30_000);
    assert.equal(app.exitCode, 0);
    await ate("os processos sumirem", async () => familia().length === 0, 20_000);
    ok("fecha sem deixar processo");
  } catch (e) {
    console.error(saida);
    throw e;
  } finally {
    if (app.exitCode === null) spawnSync("taskkill", ["/pid", String(app.pid), "/T", "/F"]);
  }
}

if (statSync(alvo).isDirectory()) {
  console.log(`App montado: ${alvo} (${mb(tamanho(alvo))})`);
  const casa = join(temp, "casa");
  for (const p of ["AppData/Roaming", "AppData/Local"]) mkdirSync(join(casa, p), { recursive: true });
  const env = { ...process.env, USERPROFILE: casa, HOME: casa, APPDATA: join(casa, "AppData", "Roaming"), LOCALAPPDATA: join(casa, "AppData", "Local"), CODEY_DADOS: join(temp, "dados"), CODEY_PORTA: String(PORTA) };
  delete env.ELECTRON_RUN_AS_NODE;
  await testarApp(alvo, env, env.CODEY_DADOS);
} else {
  assert.ok(process.env.GITHUB_ACTIONS === "true", "Instalar de verdade só no GitHub: aqui, teste a pasta release/win-unpacked.");
  console.log(`Instalador: ${basename(alvo)} (${mb(statSync(alvo).size)})`);
  execFileSync(alvo, ["/S"], { timeout: 300_000 });
  const registro = () => lista(`Get-ItemProperty HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\* | Where-Object { $_.DisplayName -like 'Codey*' } | Select-Object DisplayName, DisplayVersion, Publisher, InstallLocation, UninstallString, QuietUninstallString`);
  const [app] = await ate("o registro da instalação", async () => { const r = registro(); return r.length && r; });
  console.log(app);
  assert.equal(app.DisplayVersion, versao);
  assert.equal(app.Publisher, "Fun Code");
  const desinstalador = app.UninstallString.match(/^"([^"]+)"/)[1];
  const pasta = resolve(desinstalador, "..");
  const info = JSON.parse(ps(`(Get-Item '${join(pasta, "codey.exe")}').VersionInfo | Select-Object ProductName, CompanyName, FileDescription, ProductVersion | ConvertTo-Json -Compress`));
  assert.deepEqual([info.ProductName, info.CompanyName], ["Codey", "Fun Code"]);
  assert.doesNotMatch(JSON.stringify([app, info]), /fuse/i);
  const atalhos = () => ["Desktop", "Programs"].map((p) => existsSync(join(ps(`[Environment]::GetFolderPath('${p}')`), "Codey.lnk")));
  assert.deepEqual(atalhos(), [true, true], "atalhos");
  ok(`instalado em ${pasta} (${mb(tamanho(pasta))}), só para o usuário, com atalhos`);

  const env = { ...process.env };
  for (const k of ["ELECTRON_RUN_AS_NODE", "CODEY_DADOS", "CODEY_PORTA"]) delete env[k];
  const dados = join(process.env.APPDATA, "codey"); // o lugar de verdade, como no PC do aluno
  await testarApp(pasta, env, dados);

  execFileSync(desinstalador, ["/currentuser", "/S"], { timeout: 120_000 });
  await ate("a pasta do app sumir", async () => !existsSync(join(pasta, "codey.exe")), 120_000);
  await ate("o registro sumir", async () => registro().length === 0);
  assert.deepEqual(atalhos(), [false, false], "atalhos depois de desinstalar");
  assert.ok(existsSync(join(dados, "config", "projetos.json")), "os dados do aluno devem ficar");
  ok("desinstalado: programa, registro e atalhos somem; os dados do aluno ficam");
}
console.log("Tudo certo.");
