// Palavra de ativação ("Codey", ou a que o aluno escolher): decide, só com o texto transcrito localmente, se a fala é para o assistente.
// Nada sai do computador antes de passar por aqui.

// "no" e "eu" não são vocativos: o Parakeet os inventa antes da palavra ("No Codey, como estão...").
const VOCATIVOS = new Set(["no", "eu", "em", "ei", "eis", "ey", "hei", "hey", "oi", "ok", "okay", "ola", "alo", "e", "fala"]);
const DESPEDIDAS = new Set([
  "obrigado", "obrigada", "muito obrigado", "muito obrigada", "valeu", "tchau", "pode parar", "para", "pare",
  "ate mais", "ate logo", "so isso", "e so isso", "era isso", "era so isso", "pode ir", "chega", "encerrar", "dispensado",
]);

/** Minúsculas, sem acento e sem pontuação. */
export const normalizar = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Aproxima grafias que o Parakeet troca entre si: "Djarvis", "Jarves", "Jarviz", "Yarvis"; "Kodey". */
const chave = (p: string) =>
  p.replace(/^(dj|dz|y)/, "j").replace(/w/g, "v").replace(/k/g, "c").replace(/z/g, "s").replace(/ss/g, "s").replace(/ee/g, "e").replace(/(?<=v)e/g, "i");

// "Codey" soa como "côudi": Codi, Cody, Codei, Coudey, Codie. "Codex" fica a uma letra e é o nome de uma IA; "code",
// "coder" e "codo" também não chamam. Por isso a lista é fechada, sem a folga de uma letra das outras palavras.
// shortcut: grafias previstas pelo som, ainda não medidas com vozes reais; medir com verificar-espera.ts.
const OUVIDO_CODEY = /^cou?dd?(?:e[iy]|i|y|ie)$/;

function distancia(a: string, b: string): number {
  let ant = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const at = [i];
    for (let j = 1; j <= b.length; j++) at[j] = Math.min(ant[j] + 1, at[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    ant = at;
  }
  return ant[b.length];
}

/**
 * Se a frase começa pela palavra de ativação (aceita um vocativo antes, como "ei" ou "ok"), devolve o resto
 * da frase como foi transcrito; senão, null. Só olha o começo: "o Jarvis disse" não ativa.
 */
export function detectarAtivacao(texto: string, palavra = "Jarvis"): { resto: string } | null {
  const alvo = chave(normalizar(palavra).replace(/ /g, ""));
  if (!alvo) return null;
  const limite = alvo.length >= 5 ? 1 : 0; // uma letra de folga só em palavras longas: "jardim" fica a 2 de "jarvis"
  const brutos = texto.trim().split(/\s+/);
  const norm = brutos.map((b) => normalizar(b).replace(/ /g, ""));
  let i = norm[0] && VOCATIVOS.has(norm[0]) ? 1 : 0;
  // Um vocativo que é a própria palavra ("Ok" como ativação) não é pulado.
  if (i === 1 && chave(norm[0]) === alvo) i = 0;
  const um = chave(norm[i] ?? "");
  let usados = 0;
  if (alvo === "codey") {
    // "Co dei", "Cou di": duas palavras só quando a primeira não é uma palavra comum.
    usados = OUVIDO_CODEY.test(um) ? 1 : /^cou?$/.test(um) && OUVIDO_CODEY.test(um + chave(norm[i + 1] ?? "")) ? 2 : 0;
  } else if (um && distancia(um, alvo) <= limite) usados = 1;
  // "Jar vis": duas palavras coladas só valem se formarem exatamente a palavra.
  else if (um && norm[i + 1] && chave(um + norm[i + 1]) === alvo) usados = 2;
  if (!usados) return null;
  const resto = brutos.slice(i + usados).join(" ").replace(/^[\s,.;:!?…-]+/, "");
  return { resto };
}

/** "Obrigado", "pode parar", "tchau, Jarvis": encerra o modo conversa. Frases com pedido junto não contam. */
export function ehDespedida(texto: string, palavra = "Jarvis"): boolean {
  const alvo = normalizar(palavra);
  const t = normalizar(texto).split(" ").filter((p) => p !== alvo && !VOCATIVOS.has(p)).join(" ");
  return DESPEDIDAS.has(t);
}
