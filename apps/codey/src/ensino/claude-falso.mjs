// Só para testes: faz o papel do programa do Claude, com o mesmo protocolo, sem modelo, conta nem internet.
// Atende os pedidos prontos da semana 1: mostra o plano, cria a página depois do ok, salva e envia, e volta o arquivo.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const sessao = "11111111-1111-4111-8111-111111111111";
const mandar = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
const git = (...a) => execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const pagina = (titulo, cor) => `<!doctype html>\n<html lang="pt-BR">\n<meta charset="utf-8">\n<style>h1 { color: ${cor}; }</style>\n<h1>${titulo}</h1>\n</html>\n`;

/** A IA mexendo no ajustes.js como ela quiser: outra ordem, comentários, aspas simples, outro nome ou um erro. */
function ajustes(texto) {
  const atual = readFileSync("ajustes.js", "utf8");
  if (/reorganize/.test(texto)) {
    const linhas = atual.split(/\r?\n/).filter((l) => l.startsWith("const ")).reverse();
    const novas = linhas.map((l) => l.replace(/"([^"']*)"/, "'$1'").replace(/^const velocidade = \d+;/, "const velocidade = 250;"));
    writeFileSync("ajustes.js", `// Arrumado pela IA\n${novas.join("\n// ----\n")}\nconst novidade = 1;\n`);
    return "Reorganizei os ajustes.";
  }
  if (/renomeie/.test(texto)) writeFileSync("ajustes.js", atual.replace("const velocidade", "const rapidez"));
  else if (/quebre/.test(texto)) writeFileSync("ajustes.js", `${atual}const sobrou = ;\n`);
  return "Mexi no ajustes.js.";
}

function atender(texto) {
  if (/ajustes/.test(texto)) return ajustes(texto);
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
