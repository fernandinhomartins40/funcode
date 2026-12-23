import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { MSG_SEM_LOGIN, MSG_CHAVE_RECUSADA, criarMotorClaude } from "./claude.js";
import { SEM_LOGIN as SEM_LOGIN_CODEX, ambienteCodex } from "./codex.js";
import { MSG_SEM_LOGIN as MSG_SEM_LOGIN_AGY, ambienteAntigravity } from "./antigravity.js";
import type { EventosTurno } from "./contrato.js";
import { ambienteDoPerfil } from "../perfis.js";

const eventos: EventosTurno = {
  sessao() {},
  texto() {},
  ferramenta() {},
  pedirPermissao: async () => ({ permitir: false }),
  limite() {},
};
const turno = { texto: "oi", pasta: ".", conta: { id: "c", pasta: "." }, sinal: new AbortController().signal, eventos };

test("conta sem login vira a mensagem em português, venha por exceção ou por result", async () => {
  const lanca = criarMotorClaude((() => {
    throw new Error("Claude Code returned an error result: Not logged in · Please run /login");
  }) as never);
  assert.equal((await lanca.executarTurno(turno)).erro, MSG_SEM_LOGIN);

  const result = criarMotorClaude((() =>
    (async function* () {
      yield { type: "result", subtype: "success", is_error: true, result: "Not logged in · Please run /login", session_id: "s" };
    })()) as never);
  assert.equal((await result.executarTurno(turno)).erro, MSG_SEM_LOGIN);
});

test("outro erro continua aparecendo com o detalhe", async () => {
  const lanca = criarMotorClaude((() => {
    throw new Error("disco cheio");
  }) as never);
  assert.equal((await lanca.executarTurno(turno)).erro, "Erro: disco cheio");
});

test("aviso de login ou de chave do SDK não vira texto da conversa; o erro sai em português", async () => {
  const casos = [
    ["Not logged in · Please run /login", MSG_SEM_LOGIN],
    ["Invalid API key · Fix external API key", MSG_CHAVE_RECUSADA],
  ] as const;
  for (const [aviso, esperado] of casos) {
    const textos: string[] = [];
    const motor = criarMotorClaude((() =>
      (async function* () {
        yield { type: "assistant", message: { content: [{ type: "text", text: "Olá" }, { type: "text", text: aviso }] }, session_id: "s" };
        yield { type: "result", subtype: "success", is_error: true, result: aviso, session_id: "s" };
      })()) as never);
    const r = await motor.executarTurno({ ...turno, eventos: { ...eventos, texto: (t) => textos.push(t) } });
    assert.equal(r.erro, esperado);
    assert.deepEqual(textos, ["Olá"]);
  }
});

/** Roda um turno e devolve as opções que foram para o SDK. */
async function opcoesDoTurno(pasta: string, extra: Partial<EventosTurno> = {}) {
  let opcoes: any;
  const motor = criarMotorClaude(((q: any) => {
    opcoes = q.options;
    return (async function* () {
      yield { type: "result", subtype: "success", is_error: false, result: "ok", session_id: "s" };
    })();
  }) as never);
  await motor.executarTurno({ ...turno, pasta, eventos: { ...eventos, ...extra } });
  return opcoes;
}

test("configuração que veio com o projeto não vale: hooks, servidores e endereço da IA rodariam sem cartão", async () => {
  const pasta = mkdtempSync(join(tmpdir(), "codey-claude-"));
  assert.deepEqual((await opcoesDoTurno(pasta)).settingSources, ["user"]);
  // O CLAUDE.md continua chegando, só como texto.
  writeFileSync(join(pasta, "CLAUDE.md"), "Use tabs neste projeto.");
  assert.match((await opcoesDoTurno(pasta)).systemPrompt.append, /Use tabs neste projeto/);
});

test("sempre: não repassa a sugestão larga do SDK e só aparece para comando ou endereço exato", async () => {
  const pedidos: any[] = [];
  const op = await opcoesDoTurno(".", { pedirPermissao: async (p) => (pedidos.push(p), { permitir: true, sempre: true }) });
  const sinal = { signal: new AbortController().signal };
  const larga = [{ type: "addDirectories", directories: ["C:\\"], destination: "session" }];
  for (const [f, e] of [["Bash", { command: "npm test" }], ["Write", { file_path: "C:\\fora.txt", content: "x" }], ["mcp__banco__rodar", { description: "Lista os clientes", sql: "drop table clientes" }]] as const)
    assert.deepEqual(await op.canUseTool(f, e, { ...sinal, suggestions: larga }), { behavior: "allow" }, f);
  assert.deepEqual(pedidos.map((p) => p.podeSempre), [true, false, false]);
  assert.match(pedidos[2].resumo, /drop table clientes/, "ferramenta que o Codey não conhece mostra tudo");
  await op.canUseTool("Bash", { command: `echo ${"a".repeat(5000)}; echo fim` }, sinal);
  assert.match(pedidos[3].resumo, /\[PEDIDO CORTADO: faltam \d+ letras/);
  assert.equal(pedidos[3].podeSempre, false);
});

test("as três mensagens de sem login dizem 'sem login' (o painel mostra o botão Entrar)", () => {
  for (const m of [MSG_SEM_LOGIN, SEM_LOGIN_CODEX, MSG_SEM_LOGIN_AGY]) assert.match(m, /sem login/);
});

test("sessão filha não herda a sessão do Claude Code que abriu o codey nem o redirecionamento de host", () => {
  const herdadas = { CLAUDECODE: "1", CLAUDE_CODE_SESSION_ID: "mae", CLAUDE_CODE_ENTRYPOINT: "cli", CLAUDE_CODE_USE_BEDROCK: "1", ANTHROPIC_BASE_URL: "http://x", OPENAI_BASE_URL: "http://x", GOOGLE_GENAI_USE_VERTEXAI: "1", CLAUDE_CODE_GIT_BASH_PATH: "C:/bash.exe" };
  Object.assign(process.env, herdadas);
  try {
    const claude = ambienteDoPerfil({ pasta: "C:/conta" });
    const codex = ambienteCodex({ id: "c", pasta: "C:/conta" });
    const agy = ambienteAntigravity();
    for (const env of [claude, codex, agy] as Record<string, string | undefined>[]) {
      for (const v of ["CLAUDECODE", "CLAUDE_CODE_SESSION_ID", "CLAUDE_CODE_ENTRYPOINT", "CLAUDE_CODE_USE_BEDROCK"]) assert.equal(env[v], undefined, v);
      assert.equal(env.CLAUDE_CODE_GIT_BASH_PATH, "C:/bash.exe", "configuração da máquina fica");
      assert.ok(env.PATH ?? env.Path, "mantém o resto do ambiente");
    }
    assert.equal(claude.ANTHROPIC_BASE_URL, undefined);
    assert.equal(codex.OPENAI_BASE_URL, undefined);
    assert.equal(agy.GOOGLE_GENAI_USE_VERTEXAI, undefined);
    assert.equal(claude.CLAUDE_CONFIG_DIR, "C:/conta");
    assert.equal(claude.CLAUDE_AGENT_SDK_CLIENT_APP, "codey/1.0");
  } finally {
    for (const k of Object.keys(herdadas)) delete process.env[k];
  }
});

test("MCP do codey vai em mcpServers com a chave no cabeçalho e as ferramentas liberadas", async () => {
  let opcoes: any;
  const m = criarMotorClaude(((q: any) => ((opcoes = q.options), (async function* () {})())) as never);
  await m.executarTurno({ ...turno, mcp: { url: "http://127.0.0.1:1/mcp", chave: "k" } });
  assert.deepEqual(opcoes.mcpServers.codey, { type: "http", url: "http://127.0.0.1:1/mcp", headers: { Authorization: "Bearer k" }, timeout: 1_800_000 });
  assert.deepEqual(opcoes.allowedTools, ["mcp__codey"]);
  await m.executarTurno(turno);
  assert.equal(opcoes.mcpServers, undefined);
});

test("uso do turno vem do result: entrada soma o cache, custo em dólar", async () => {
  const m = criarMotorClaude((() =>
    (async function* () {
      yield { type: "result", subtype: "success", is_error: false, result: "ok", session_id: "s", total_cost_usd: 0.25,
        usage: { input_tokens: 100, output_tokens: 40, cache_read_input_tokens: 800, cache_creation_input_tokens: 100 } };
    })()) as never);
  assert.deepEqual((await m.executarTurno(turno)).uso, { tokensEntrada: 1000, tokensSaida: 40, tokensCache: 800, usd: 0.25 });
});

test("conversa: Claude sem ferramenta, MCP, ajuste do computador nem conversa salva; o texto vai como veio", async () => {
  let pedido: any;
  const partes: string[] = [];
  const motor = criarMotorClaude(((p: unknown) => {
    pedido = p;
    return (async function* () {
      yield { type: "stream_event", parent_tool_use_id: null, event: { type: "content_block_start" } };
      for (const text of ["Oi. ", "Tudo certo."]) yield { type: "stream_event", parent_tool_use_id: null, event: { type: "content_block_delta", delta: { type: "text_delta", text } } };
      yield { type: "result", subtype: "success", is_error: false, result: "Oi. Tudo certo.", session_id: "s" };
    })();
  }) as never);
  const mcp = { url: "http://127.0.0.1:1", chave: "x" };
  const r = await motor.executarTurno({ ...turno, sessaoId: "velha", semPedir: true, mcp, esforco: "low", conversa: { sistema: "Você é o Codey." }, eventos: { ...eventos, parcial: (t) => partes.push(t) } });
  assert.deepEqual([r.ok, r.resumo, partes], [true, "Oi. Tudo certo.", ["Oi. ", "Oi. Tudo certo."]]);
  const o = pedido.options;
  assert.equal(pedido.prompt, "oi");
  assert.deepEqual([o.tools, o.mcpServers, o.strictMcpConfig, o.settingSources, o.systemPrompt, o.persistSession, o.maxTurns, o.effort], [[], {}, true, [], "Você é o Codey.", false, 1, "low"]);
  assert.deepEqual([o.resume, o.allowedTools, o.permissionMode], [undefined, undefined, undefined]);
  assert.equal((await o.canUseTool("Bash", {}, {})).behavior, "deny");
});

test("conversa cancelada: fecha o programa na hora e não vira resposta boa", async () => {
  const c = new AbortController();
  let fechou = 0;
  let soltar = () => {};
  const motor = criarMotorClaude((() =>
    Object.assign(
      (async function* () {
        yield { type: "stream_event", parent_tool_use_id: null, event: { type: "content_block_delta", delta: { type: "text_delta", text: "Uma. " } } };
        await new Promise<void>((r) => (soltar = r)); // o programa ainda gera; só o close() acaba com isso
      })(),
      { close: () => (fechou++, soltar()) },
    )) as never);
  const r = await motor.executarTurno({ ...turno, sinal: c.signal, conversa: { sistema: "s" }, eventos: { ...eventos, parcial: () => setTimeout(() => c.abort(), 5) } });
  assert.deepEqual([r.ok, r.erro, fechou], [false, "Interrompido.", 1]);
});
