import { quebrar } from "@funcode/db/roteiro";

// Cores do código, sem dependência: comentário, texto entre aspas, palavra da linguagem, marca e número.
const PALAVRAS =
  "const|let|var|function|return|if|else|for|while|of|in|new|await|async|import|export|from|class|try|catch|throw|true|false|null|undefined" +
  "|select|insert|into|values|update|delete|create|table|policy|alter|enable|row|level|security|where|order|by|not|primary|key|references|default|check|returns|language|begin|end|declare|raise|exception|using|with|on|and|or";
const COMENTARIO: Record<string, string> = {
  js: "\\/\\/.*$|\\/\\*.*?\\*\\/",
  jsx: "\\/\\/.*$|\\/\\*.*?\\*\\/",
  css: "\\/\\*.*?\\*\\/",
  html: "<!--.*?-->",
  sql: "--.*$",
  bash: "(?<=^|\\s)#.*$",
  terminal: "(?<=^|\\s)#.*$",
  yaml: "(?<=^|\\s)#.*$",
  dockerfile: "(?<=^|\\s)#.*$",
};
const CORES = ["text-fraco italic", "text-lima", "text-lilas", "text-lilas font-semibold", "text-alerta"];

export function colorir(linha: string, linguagem: string) {
  const regra = new RegExp(
    [
      COMENTARIO[linguagem] ?? "(?!)",
      `"(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*'|\`[^\`]*\``,
      /^(yaml|dockerfile)$/.test(linguagem) ? "^\\s*(?:- )?[A-Za-z_][\\w.-]*:(?=\\s|$)|^[A-Z]+(?= )" : `\\b(?:${PALAVRAS})\\b`,
      /^(html|jsx)$/.test(linguagem) ? "<\\/?[A-Za-z!][\\w-]*|\\/?>" : "(?!)",
      "\\b\\d+(?:\\.\\d+)?\\b",
    ]
      .map((p) => `(${p})`)
      .join("|"),
    linguagem === "sql" ? "gi" : "g",
  );
  const saida: React.ReactNode[] = [];
  let fim = 0;
  for (const m of linha.matchAll(regra)) {
    saida.push(linha.slice(fim, m.index));
    saida.push(<span key={m.index} className={CORES[m.slice(1).findIndex((g) => g !== undefined)]}>{m[0]}</span>);
    fim = m.index + m[0].length;
  }
  saida.push(linha.slice(fim));
  return saida;
}

const NOMES: Record<string, string> = { js: "JavaScript", jsx: "React", html: "HTML", css: "CSS", sql: "SQL", bash: "Comandos", terminal: "Comandos", yaml: "YAML", dockerfile: "Dockerfile" };
export const nomeDaLinguagem = (l: string) => NOMES[l] ?? "Texto";

/** As linhas já quebradas na largura do telão: nada é cortado nem rola para o lado. */
export function Linhas({ codigo, linguagem, colunas }: { codigo: string; linguagem: string; colunas?: number }) {
  return quebrar(codigo, colunas).map((l, i) => (
    <span key={i} className="block">
      {l.texto ? colorir(l.texto, linguagem) : " "}
    </span>
  ));
}
