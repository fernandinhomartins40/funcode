// Só para testes: o que a IA de mentira responde e faz, igual no Claude e no Codex falsos. Sem modelo, conta nem internet.
// Atende os pedidos prontos da semana 1: monta o plano do Codey, mostra o plano, cria a página, salva, envia e volta o arquivo.
// `mao` é como cada programa mexe no projeto: `escrever(arquivo, texto)` e `git(...argumentos)`, que lançam se o aluno negar.
import { readFileSync } from "node:fs";

const pagina = (titulo, cor) => `<!doctype html>\n<html lang="pt-BR">\n<meta charset="utf-8">\n<style>h1 { color: ${cor}; }</style>\n<h1>${titulo}</h1>\n</html>\n`;

/** A IA mexendo no ajustes.js como ela quiser: outra ordem, comentários, aspas simples, outro nome ou um erro. */
async function ajustes(texto, mao) {
  const atual = readFileSync("ajustes.js", "utf8");
  if (/reorganize/.test(texto)) {
    const linhas = atual.split(/\r?\n/).filter((l) => l.startsWith("const ")).reverse();
    const novas = linhas.map((l) => l.replace(/"([^"']*)"/, "'$1'").replace(/^const velocidade = \d+;/, "const velocidade = 250;"));
    await mao.escrever("ajustes.js", `// Arrumado pela IA\n${novas.join("\n// ----\n")}\nconst novidade = 1;\n`);
    return "Reorganizei os ajustes.";
  }
  if (/renomeie/.test(texto)) await mao.escrever("ajustes.js", atual.replace("const velocidade", "const rapidez"));
  else if (/quebre/.test(texto)) await mao.escrever("ajustes.js", `${atual}const sobrou = ;\n`);
  return "Mexi no ajustes.js.";
}

/** O plano que o Codey pede antes de mandar o trabalho (coordenador.ts). A instrução leva o pedido do aluno. */
function plano(texto) {
  const pedido = /Pedido do dono: ([\s\S]*)/.exec(texto)[1];
  const cor = /cor \w+/.exec(pedido)?.[0];
  const tarefa = cor ? { titulo: "Mudar a cor do título", instrucao: `Mude para a ${cor}.` } : { titulo: "Criar a página", instrucao: "Você pode fazer a página no index.html, com o título e a lista." };
  return JSON.stringify({ resposta: cor ? "Mudo só a cor." : "Um arquivo só, com o título e a lista. Sem formulário.", perguntas: [], tarefas: [{ ...tarefa, tipo: "codigo", depende: [] }] });
}

export async function atender(texto, mao) {
  if (/Pedido do dono:/.test(texto)) return plano(texto);
  if (/ajustes/.test(texto)) return ajustes(texto, mao);
  if (/mostre o plano/.test(texto)) return "Meu plano: um arquivo index.html com o título e a lista. Posso começar?";
  if (/pode fazer/.test(texto)) {
    await mao.escrever("index.html", pagina("Minhas plantas", "green"));
    return "Criei o index.html. Teste cada item.";
  }
  if (/demore/.test(texto)) return new Promise(() => {}); // o app fecha no meio deste
  const endereco = /repositório (https:\/\/github\.com\/\S+?\.git)/.exec(texto)?.[1];
  if (endereco) {
    await mao.git("config", `url.${process.env.FALSO_GITHUB}.insteadOf`, endereco);
    await mao.git("remote", "add", "origin", endereco);
  }
  if (/Volte o arquivo/.test(texto)) return await mao.git("checkout", "--", "index.html"), "Voltei com git checkout.";
  const cor = /cor (\w+)/.exec(texto)?.[1];
  if (cor) await mao.escrever("index.html", readFileSync("index.html", "utf8").replace(/color: \w+/, `color: ${cor}`));
  if (/commit|Salve uma versão/.test(texto)) {
    await mao.git("add", "-A");
    await mao.git("commit", "-q", "-m", cor ? `Muda a cor para ${cor}` : "Cria a primeira página");
    await mao.git("push", "-q", "-u", "origin", "HEAD");
    return "Salvei e enviei.";
  }
  return "Pronto.";
}
