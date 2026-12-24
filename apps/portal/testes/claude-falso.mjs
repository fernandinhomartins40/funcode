// Faz o papel do programa do Claude nos testes do Codey: mesmo protocolo, sem modelo, sem conta e sem internet.
// Escreve em CLAUDE_FALSO_LOG o que recebeu. "pedir: X" no texto faz pedir permissão para o comando X.
import { appendFileSync } from "node:fs";
import { createInterface } from "node:readline";

const sessao = "11111111-1111-4111-8111-111111111111";
const mandar = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
const anotar = (m) => appendFileSync(process.env.CLAUDE_FALSO_LOG, `${JSON.stringify(m)}\n`);
let responder;
const falar = (texto) => mandar({ type: "assistant", session_id: sessao, parent_tool_use_id: null, message: { role: "assistant", content: [{ type: "text", text: texto }] } });

for await (const bruto of createInterface({ input: process.stdin })) {
  const m = JSON.parse(bruto);
  if (m.type === "control_request") mandar({ type: "control_response", response: { subtype: "success", request_id: m.request_id, response: { commands: [], models: [], account: {}, output_style: "default", available_output_styles: [] } } });
  else if (m.type === "control_response") responder?.(m.response.response);
  else if (m.type === "user") void turno(m);
}

async function turno(m) {
  const c = m.message.content;
  const texto = typeof c === "string" ? c : c.map((x) => x.text ?? "").join("");
  anotar({ texto, args: process.argv.slice(2) });
  mandar({ type: "system", subtype: "init", session_id: sessao, cwd: process.cwd(), tools: [], mcp_servers: [], model: "falso", permissionMode: "default" });
  const comando = /pedir: (.+)/.exec(texto)?.[1];
  if (comando) {
    const resposta = new Promise((r) => (responder = r));
    mandar({ type: "control_request", request_id: "p1", request: { subtype: "can_use_tool", tool_name: "Bash", input: { command: comando }, tool_use_id: "t1" } });
    const r = await resposta;
    anotar({ permissao: r.behavior });
    falar(r.behavior === "allow" ? "Rodei o comando." : "Certo, não rodei.");
  } else falar("Pronto, mudei C:\\Users\\alguem\\jogo\\nave.js.\n```\nsegredo do arquivo\n```");
  const fim = { type: "result", subtype: "success", is_error: false, result: "Pronto.", session_id: sessao, duration_ms: 1, num_turns: 1, total_cost_usd: 0, usage: {} };
  process.stdout.write(`${JSON.stringify(fim)}\n`, () => process.exit(0));
}
