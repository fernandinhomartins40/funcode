// Como a IA da esfera pede uma ação: uma linha de texto "@acao-CODIGO {json}" no meio da resposta. É texto, e não ferramenta
// do Claude ou do Codex, para valer igual nos dois e para nada rodar fora do app: quem executa é rodarFerramenta (cerebro.ts).
// O código muda a cada mensagem do aluno. Um texto de projeto ou de log que imite uma ação não tem como adivinhá-lo.

export interface AcaoPedida {
  nome: string;
  argumentos: string; // JSON dos argumentos; o que não deu para ler vai cru, e vira erro ao rodar
}

/** Fim do objeto JSON que começa em `i`, ou -1 se ainda não fechou. */
function fimDoObjeto(t: string, i: number): number {
  let fundo = 0;
  let aspas = false;
  for (let k = i; k < t.length; k++) {
    const c = t[k];
    if (aspas) {
      if (c === "\\") k++;
      else if (c === '"') aspas = false;
    } else if (c === '"') aspas = true;
    else if (c === "{") fundo++;
    else if (c === "}" && --fundo === 0) return k + 1;
  }
  return -1;
}

/** Recebe a resposta em pedaços: devolve o texto para falar e guarda as ações. */
export function criarLeitorDeAcoes(codigo: string) {
  const marca = "@acao-";
  const acoes: AcaoPedida[] = [];
  let buffer = "";

  function ler(bruto: string): void {
    try {
      const j = JSON.parse(bruto) as { nome?: unknown; args?: unknown };
      acoes.push({ nome: String(j.nome ?? ""), argumentos: JSON.stringify(j.args ?? {}) });
    } catch {
      acoes.push({ nome: bruto.match(/"nome"\s*:\s*"(\w+)"/)?.[1] ?? "", argumentos: bruto.slice(0, 200) });
    }
  }

  function andar(fim: boolean): string {
    let falar = "";
    for (;;) {
      const i = buffer.indexOf("@");
      if (i < 0) {
        falar += buffer;
        buffer = "";
        return falar;
      }
      falar += buffer.slice(0, i);
      buffer = buffer.slice(i);
      if (!buffer.startsWith(marca)) {
        if (!fim && marca.startsWith(buffer)) return falar; // pode ser o começo da marca: espera o resto
        falar += "@";
        buffer = buffer.slice(1);
        continue;
      }
      const abre = buffer.indexOf("{");
      const quebra = buffer.indexOf("\n");
      const semObjeto = quebra >= 0 && (abre < 0 || quebra < abre); // a linha acabou sem JSON
      const ate = semObjeto ? quebra : abre < 0 ? -1 : fimDoObjeto(buffer, abre);
      if (ate < 0 && !fim) return falar;
      const inteira = buffer.slice(0, ate < 0 ? buffer.length : ate);
      buffer = buffer.slice(inteira.length);
      // Sem o código desta mensagem, não é um pedido da IA: some, sem falar e sem rodar.
      if (inteira.slice(marca.length, abre < 0 ? undefined : abre).trim() === codigo) ler(abre < 0 ? "" : inteira.slice(abre));
    }
  }

  return {
    acoes,
    adicionar: (pedaco: string) => ((buffer += pedaco), andar(false)),
    finalizar: () => andar(true),
  };
}
