// Só para testes: faz o papel do programa do Claude, com o mesmo protocolo. O que ele responde está em ia-falsa.mjs.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { atender } from "./ia-falsa.mjs";

const sessao = "11111111-1111-4111-8111-111111111111";
const mandar = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
const mao = { escrever: writeFileSync, git: (...a) => execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }) };

for await (const bruto of createInterface({ input: process.stdin })) {
  const m = JSON.parse(bruto);
  if (m.type === "control_request") mandar({ type: "control_response", response: { subtype: "success", request_id: m.request_id, response: { commands: [], models: [], account: {}, output_style: "default", available_output_styles: [] } } });
  else if (m.type === "user") void turno(m);
}

async function turno(m) {
  const c = m.message.content;
  mandar({ type: "system", subtype: "init", session_id: sessao, cwd: process.cwd(), tools: [], mcp_servers: [], model: "falso", permissionMode: "default" });
  const texto = await atender(typeof c === "string" ? c : c.map((x) => x.text ?? "").join(""), mao);
  mandar({ type: "assistant", session_id: sessao, parent_tool_use_id: null, message: { role: "assistant", content: [{ type: "text", text: texto }] } });
  const fim = { type: "result", subtype: "success", is_error: false, result: texto, session_id: sessao, duration_ms: 1, num_turns: 1, total_cost_usd: 0, usage: {} };
  process.stdout.write(`${JSON.stringify(fim)}\n`, () => process.exit(0));
}
