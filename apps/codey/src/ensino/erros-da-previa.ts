// Os erros do projeto em palavras simples. Recebe o que a prévia contou: é texto do projeto e só é mostrado como texto.
export interface ErroDaPrevia {
  tipo: "erro" | "faltou" | "bloqueado" | "aviso";
  mensagem: string;
  arquivo: string;
  linha: number;
}

const REGRAS: [RegExp, (m: RegExpExecArray) => string][] = [
  [/(\S+) is not defined/, (m) => `O código usa "${m[1]}", que não existe. Confira se o nome está escrito do mesmo jeito onde foi criado.`],
  [/Cannot read propert(?:y|ies) of (?:undefined|null) \(reading '(.+?)'\)/, (m) => `O código tentou ler "${m[1]}" de algo que não existe.`],
  [/Cannot set propert(?:y|ies) of (?:undefined|null) \(setting '(.+?)'\)/, (m) => `O código tentou guardar "${m[1]}" em algo que não existe. Confira o nome do elemento ou da variável.`],
  [/(\S+) is not a function/, (m) => `O código chamou "${m[1]}" como se fosse uma ação, e não é.`],
  [/Assignment to constant variable/, () => "O código tentou mudar uma constante. Constante (const) não muda: use let."],
  [/Identifier '(.+?)' has already been declared/, (m) => `O nome "${m[1]}" foi criado duas vezes.`],
  [/Unexpected token 'export'|Cannot use import statement/, () => "O arquivo usa export ou import, mas a página carrega como script comum. Tire o export ou o import."],
  [/Unexpected end of input/, () => "O arquivo acaba antes da hora: falta fechar um parêntese, colchete ou chave."],
  [/Invalid or unterminated|Unterminated|missing \) after argument list/, () => "Falta fechar aspas ou parênteses."],
  [/SyntaxError|Unexpected (token|identifier|string|number)/, () => "Há um erro de escrita no código: sobra ou falta um sinal."],
  [/Maximum call stack/, () => "Uma função está chamando a si mesma sem parar."],
  [/Failed to fetch|NetworkError/, () => "O projeto tentou buscar algo e não conseguiu. Confira o endereço."],
];

export function explicarErro(e: ErroDaPrevia): { texto: string; onde: string; original: string } {
  const onde = e.arquivo && e.tipo === "erro" ? `${e.arquivo}${e.linha ? `, linha ${e.linha}` : ""}` : "";
  if (e.tipo === "faltou") return { texto: `Não achei o arquivo "${e.arquivo}". Confira o nome e a pasta, e não comece o caminho com /.`, onde: "", original: "" };
  if (e.tipo === "bloqueado") return { texto: `A prévia não deixa acessar "${e.arquivo || "este endereço"}". Endereços de fora precisam começar com https.`, onde: "", original: "" };
  if (e.tipo === "aviso") return { texto: e.mensagem, onde: "", original: "" };
  const regra = REGRAS.find(([r]) => r.test(e.mensagem));
  return { texto: regra ? regra[1](regra[0].exec(e.mensagem)!) : "O projeto deu um erro.", onde, original: e.mensagem };
}

/** Só aceita o formato esperado, com tamanhos limitados: o que vem do iframe é do projeto. */
export function lerMensagemDaPrevia(dado: unknown): ErroDaPrevia | undefined {
  const d = dado as Partial<Record<string, unknown>> | null;
  if (!d || d.codey !== "previa" || !["erro", "faltou", "bloqueado", "aviso"].includes(d.tipo as string)) return undefined;
  const texto = (x: unknown, n: number) => (typeof x === "string" ? x.slice(0, n) : "");
  return { tipo: d.tipo as ErroDaPrevia["tipo"], mensagem: texto(d.mensagem, 300), arquivo: texto(d.arquivo, 200), linha: Number.isInteger(d.linha) ? (d.linha as number) : 0 };
}
