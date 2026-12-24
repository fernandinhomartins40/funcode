import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBERA_LINHA, mascarar, nomeDeSegredo, procurarSegredos } from "./segredos.js";

// Montados em pedaços: inteiros, disparariam a varredura de segredos do próprio GitHub.
const letras = "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8s9T0";
const j = (...p: string[]) => p.join("");
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const passe = (role: string) => j(b64({ alg: "HS256", typ: "JWT" }), ".", b64({ role, iss: "supabase" }), ".", letras);
const achar = async (texto: string | Buffer, nome = "x.js") => (await procurarSegredos(nome, Buffer.from(texto))).map((a) => `${a.linha}:${a.tipo}`);

test("chaves de formato conhecido são achadas, na linha certa", async () => {
  for (const s of [
    j("-----BEGIN RSA PRIV", "ATE KEY-----"), j("sk-", "ant-api03-", letras), j("sk-", "proj-", letras), j("AI", "za", letras.slice(0, 35)), j("gh", "p_", letras), j("gh", "u_", letras), j("github", "_pat_", letras),
    j("glp", "at-", letras), j("np", "m_", letras.slice(0, 36)), j("sb_", "secret_", letras), j("sk_", "live_", letras), j("xo", "xb-", letras), j("AK", "IA", "ABCDEFGHIJ123456"), j("fc", "d_", letras), passe("service_role"),
    j("$a", "act_", letras), j("GOC", "SPX-", letras), j("cf", "ut_", letras), j("cf", "at_", letras), j("cf", "k_", letras), j("12345678", "90:A", "A", letras),
  ]) {
    assert.equal((await achar(`um\ndois\n  const c = f("${s}")\n`))[0]?.split(":")[0], "3", s.slice(0, 8));
    const [a] = await procurarSegredos("x", Buffer.from(s));
    assert.ok(a && !JSON.stringify(a).includes(s.slice(0, 12)), "a tela não mostra o segredo");
  }
});

test("chave e senha achadas pelo jeito, em código, JSON e configuração", async () => {
  for (const s of [`const senha = "gato1234"`, `const senha = "abobora"`, `{"password": "Rex@2020"}`, `apiKey: '${letras}'`, `SENHA_DO_BANCO=abc12345`, `postgres://app:${j("s3gr", "edo")}@db.exemplo.com/x`, `$env:API_TOKEN = "${letras}"`]) assert.equal((await achar(s)).length, 1, s);
});

test("o que não é segredo não barra o aluno", async () => {
  for (const s of [
    `<input type="password" name="senha" placeholder="Senha">`, `senha: "senha"`, `password: process.env.DB_PASSWORD`, `const token = await pegarToken()`, `<div class="sk-folding-cube-wrapper-container-large"></div>`,
    `"integrity": "sha512-${letras}${letras}=="`, `API_KEY=sua-chave-aqui-123`, `token: "xxxxxxxxxxxxxxxxxxxx1"`, `https://exemplo.com/a:b@c`, passe("anon"), `rotulo = "Crie uma senha com 8 letras"`, `senha: "\${valor1}"`, `const senhaCampo = "#campo-senha1"`,
  ]) assert.deepEqual(await achar(s), [], s);
});

test("a marca na linha libera só o palpite, nunca uma chave de formato conhecido", async () => {
  assert.deepEqual(await achar(`senha: "fase123" // ${LIBERA_LINHA}`), []);
  assert.equal((await achar(`x = "${j("gh", "p_", letras)}" // ${LIBERA_LINHA}`)).length, 1);
});

test("arquivo em UTF-16, binário e grande também são lidos", async () => {
  const s = j("gh", "p_", letras);
  assert.deepEqual(await achar(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(`a\n${s}`, "utf16le")])), ["2:passe do GitHub"]);
  assert.deepEqual(await achar(Buffer.from(`a\n${s}`, "utf16le")), ["2:passe do GitHub"]);
  assert.equal((await achar(Buffer.concat([Buffer.from([0, 1, 2, 3, 0]), Buffer.from(s)]))).length, 1);
  const enche = "linha comum\n".repeat(87_381); // a chave cai na emenda das janelas de 1 MB
  assert.deepEqual(await achar(`${enche}${s}\nfim`), ["87382:passe do GitHub"]);
  assert.deepEqual(await achar(`${enche}${enche}${enche}${s}`), ["262144:passe do GitHub"]);
});

test("nomes de arquivo que nunca entram, e os que podem", () => {
  for (const n of [".env", "config/.env.local", "prod.env", "chaves/servidor.pem", "id_ed25519", ".ssh/config", ".npmrc", "client_secret_1.json", "serviceAccountKey.json", "senhas.txt", ".ENV"]) assert.ok(nomeDeSegredo(n), n);
  for (const n of [".env.example", ".env.exemplo", "index.html", "ambiente.js", "senha.html", "keyboard.js", "docs/token.md"]) assert.ok(!nomeDeSegredo(n), n);
});

test("mascarar mostra pouco, e nada de senha curta", () => {
  assert.equal(mascarar("abc12345"), "••••••");
  assert.equal(mascarar(j("gh", "p_", letras)), "ghp_••••••");
});
