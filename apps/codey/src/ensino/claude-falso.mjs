// Só para testes: faz o papel do programa do Claude, com o mesmo protocolo, sem modelo, conta nem internet.
// Atende os pedidos prontos da semana 1: mostra o plano, cria a página depois do ok, salva e envia, e volta o arquivo.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const sessao = "11111111-1111-4111-8111-111111111111";
const mandar = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
const git = (...a) => execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const pagina = (titulo, cor) => `<!doctype html>\n<html lang="pt-BR">\n<meta charset="utf-8">\n<style>h1 { color: ${cor}; }</style>\n<h1>${titulo}</h1>\n</html>\n`;

function atender(texto) {
  if (/mostre o plano/.test(texto)) return "Meu plano: um arquivo index.html com o título e a lista. Posso começar?";
  if (/pode fazer/.test(texto)) {
    writeFileSync("index.html", pagina("Minhas plantas", "green"));
    return "Criei o index.html. Teste cada item.";
  }
  if (/demore/.test(texto)) return new Promise(() => {}); // o app fecha no meio deste
  const endereco = /repositório (https:\/\/github\.com\/\S+?\.git)/.exec(texto)?.[1];
  if (endereco) {
    git("config", `url.${process.env.FALSO_GITHUB}.insteadOf`, endereco);
    git("remote", "add", "origin", endereco);
  }
  if (/Volte o arquivo/.test(texto)) return git("checkout", "--", "index.html"), "Voltei com git checkout.";
  const cor = /cor (\w+)/.exec(texto)?.[1];
  if (cor) writeFileSync("index.html", readFileSync("index.html", "utf8").replace(/color: \w+/, `color: ${cor}`));
  if (/commit|Salve uma versão/.test(texto)) {
    git("add", "-A");
    git("commit", "-q", "-m", cor ? `Muda a cor para ${cor}` : "Cria a primeira página");
    git("push", "-q", "-u", "origin", "HEAD");
    return "Salvei e enviei.";
  }
  return "Pronto.";
}

for await (const bruto of createInterface({ input: process.stdin })) {
  const m = JSON.parse(bruto);
  if (m.type === "control_request") mandar({ type: "control_response", response: { subtype: "success", request_id: m.request_id, response: { commands: [], models: [], account: {}, output_style: "default", available_output_styles: [] } } });
  else if (m.type === "user") void turno(m);
}

async function turno(m) {
  const c = m.message.content;
  mandar({ type: "system", subtype: "init", session_id: sessao, cwd: process.cwd(), tools: [], mcp_servers: [], model: "falso", permissionMode: "default" });
  const texto = await atender(typeof c === "string" ? c : c.map((x) => x.text ?? "").join(""));
  mandar({ type: "assistant", session_id: sessao, parent_tool_use_id: null, message: { role: "assistant", content: [{ type: "text", text: texto }] } });
  const fim = { type: "result", subtype: "success", is_error: false, result: texto, session_id: sessao, duration_ms: 1, num_turns: 1, total_cost_usd: 0, usage: {} };
  process.stdout.write(`${JSON.stringify(fim)}\n`, () => process.exit(0));
}
