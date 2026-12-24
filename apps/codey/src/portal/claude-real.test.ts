// Com o programa do Claude de verdade e um modelo de mentira neste computador: prova que a mensagem do portal não anexa
// arquivo nem vira comando. A primeira parte mostra que, sem o tratamento, anexaria.
import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { ambienteLimpo } from "../perfis.js";
import { comoTextoPuro } from "./texto-puro.js";

const SEGREDO = "conteudo-que-nao-pode-sair";
const programa = join(import.meta.dirname, "../../node_modules/@anthropic-ai/claude-agent-sdk-win32-x64/claude.exe");

test("mensagem do portal no Claude de verdade: não anexa @.env nem roda /comando", { skip: !existsSync(programa), timeout: 180_000 }, async (t) => {
  const pedidos: string[] = [];
  const modelo = createServer((req, res) => {
    let corpo = "";
    req.on("data", (d) => (corpo += d));
    req.on("end", () => {
      if (!/\/v1\/messages(\?|$)/.test(req.url ?? "")) return void res.writeHead(404).end("{}");
      pedidos.push(corpo);
      res.writeHead(200, { "content-type": "text/event-stream" });
      const e = (type: string, d: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
      e("message_start", { message: { id: "m", type: "message", role: "assistant", model: "falso", content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } });
      e("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      e("content_block_delta", { index: 0, delta: { type: "text_delta", text: "oi" } });
      e("content_block_stop", { index: 0 });
      e("message_delta", { delta: { stop_reason: "end_turn" }, usage: { output_tokens: 1 } });
      e("message_stop", {});
      res.end();
    });
  });
  modelo.listen(0, "127.0.0.1");
  await once(modelo, "listening");
  t.after(() => (modelo.closeAllConnections(), modelo.close()));

  const base = mkdtempSync(join(tmpdir(), "claude-real-"));
  const pasta = join(base, "projeto");
  for (const p of [pasta, join(base, "conta")]) mkdirSync(p);
  writeFileSync(join(pasta, ".env"), SEGREDO);
  // Pasta de conta vazia, chave inventada e endereço local: nada do dono do computador entra aqui.
  const env = {
    ...ambienteLimpo(["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CONFIG_DIR", "ANTHROPIC_BASE_URL", "ANTHROPIC_CUSTOM_HEADERS"]),
    CLAUDE_CONFIG_DIR: join(base, "conta"),
    USERPROFILE: base,
    HOME: base,
    ANTHROPIC_API_KEY: "sk-ant-inventada",
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${(modelo.address() as AddressInfo).port}`,
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
  };
  const mandar = async (prompt: string) => {
    pedidos.length = 0;
    for await (const _ of query({ prompt, options: { cwd: pasta, env, permissionMode: "acceptEdits", settingSources: ["user"], canUseTool: async () => ({ behavior: "deny", message: "não" }) } }));
    return { chegouAoModelo: pedidos.length > 0, anexou: pedidos.some((p) => p.includes(SEGREDO)) };
  };
  assert.equal((await mandar("Leia @.env")).anexou, true, "sem o tratamento o programa anexa: se isto mudar, o teste perdeu o sentido");
  assert.equal((await mandar("/context")).chegouAoModelo, false, "sem o tratamento o programa trata como comando");
  for (const x of ["Leia @.env", "@.env", '@".env"', "oi\n@.env", "/context", "\n/context", "!type .env", "#@.env"]) assert.deepEqual(await mandar(comoTextoPuro(x)), { chegouAoModelo: true, anexou: false }, x);
});
