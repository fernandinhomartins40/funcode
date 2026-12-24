// O Painel de um projeto: os controles vêm do painel.json, os valores moram no ajustes.js. Os dois arquivos são do
// projeto, e o projeto é dado não confiável: o painel.json passa pelo contrato e o código nunca é executado.
import { painel as esquema } from "../contratos/index.js";
import { ErroAjuste, lerConstantes, literal, MAXIMO_AJUSTES, problemaDoValor, trocarValor, type Valor } from "./ajustes.js";
import { lerTexto, mudarArquivo } from "./arquivos.js";
import type { Controle, EstadoPainel } from "./tipos.js";

const AJUSTES = "ajustes.js";
const MAXIMO_PAINEL = 64 * 1024;

async function lerControles(pasta: string): Promise<{ painel: EstadoPainel["painel"]; controles: Controle[]; aviso?: string }> {
  const lido = await lerTexto(pasta, "painel.json", MAXIMO_PAINEL);
  if (!lido) return { painel: "sem", controles: [] };
  let bruto: unknown;
  try {
    bruto = JSON.parse(lido.texto.replace(/^\ufeff/, ""));
  } catch {
    return { painel: "invalido", controles: [], aviso: "O painel.json tem um erro de escrita: falta ou sobra vírgula, aspas ou chave." };
  }
  const r = esquema.safeParse(bruto);
  if (r.success) return { painel: "ok", controles: r.data.controles };
  const onde = r.error.issues[0]?.path.join(" > ");
  return { painel: "invalido", controles: [], aviso: `O painel.json não está no formato do Painel${onde ? ` (veja ${onde})` : ""}.` };
}

/** O valor de cada constante pedida, para o motor de missões. Sem resposta: apagada, com conta ou arquivo com erro. */
export async function valoresDeAjustes(pasta: string, chaves: string[]): Promise<Record<string, string>> {
  const lido = await lerTexto(pasta, AJUSTES, MAXIMO_AJUSTES);
  const l = lido && lerConstantes(lido.texto);
  const valores: Record<string, string> = {};
  if (!l?.ok) return valores;
  for (const chave of chaves) {
    const v = l.constantes.get(chave)?.valor;
    // Cor em maiúsculas ou minúsculas é a mesma cor.
    if (v !== undefined) valores[chave] = JSON.stringify(typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : v);
  }
  return valores;
}

export function criarPainel() {
  /** O que o Painel gravou e de onde veio, para avisar se outro gravar o valor antigo por cima (a IA que leu antes). */
  const gravados = new Map<string, { antes: Valor; depois: Valor }>();
  const id = (projeto: string, chave: string) => `${projeto}\0${chave}`;

  async function estado(projetoId: string, pasta: string): Promise<EstadoPainel> {
    const { painel, controles, aviso } = await lerControles(pasta);
    const lido = await lerTexto(pasta, AJUSTES, MAXIMO_AJUSTES);
    const leitura = lido && lerConstantes(lido.texto);
    const ajustes = !lido ? "sem" : leitura!.ok ? "ok" : "erro";
    const linhas = lido?.texto.split(/\r\n|\r|\n/) ?? [];
    const desfeitos: EstadoPainel["desfeitos"] = [];
    const lista = controles.map((c): EstadoPainel["controles"][number] => {
      if (!lido) return { ...c, travado: true, problema: "Este projeto não tem o arquivo ajustes.js." };
      if (!leitura!.ok) return { ...c, travado: true, problema: `O ajustes.js tem um erro de escrita perto da linha ${(leitura as { linha: number }).linha}.` };
      const k = leitura!.constantes.get(c.chave);
      if (!k) return { ...c, travado: true, problema: `Não achei ${c.chave} no ajustes.js. Pode ter sido apagado ou trocado de nome.` };
      const codigo = (linhas[k.linha - 1] ?? "").slice(0, 300);
      if (k.valor === undefined) return { ...c, travado: true, linha: k.linha, codigo, problema: "Aqui há uma conta ou outra forma de escrever, não um valor direto. Mude na própria linha." };
      const g = gravados.get(id(projetoId, c.chave));
      if (g && g.depois !== k.valor) {
        if (g.antes === k.valor) desfeitos.push({ chave: c.chave, rotulo: c.rotulo, valor: g.depois });
        else gravados.delete(id(projetoId, c.chave));
      }
      return { ...c, linha: k.linha, codigo, valor: k.valor, problema: problemaDoValor(c, k.valor) };
    });
    return { painel, ajustes, controles: lista, desfeitos, ...(aviso && { aviso }), ...(leitura && !leitura.ok && { linhaDoErro: leitura.linha }) };
  }

  async function mudar(projetoId: string, pasta: string, chave: unknown, valor: unknown): Promise<void> {
    const c = (await lerControles(pasta)).controles.find((x) => x.chave === chave);
    if (!c) throw new ErroAjuste("Este controle não existe no painel.json do projeto.");
    const novo = literal(c, valor);
    const achou = await mudarArquivo(pasta, AJUSTES, MAXIMO_AJUSTES, (texto) => {
      const antes = lerConstantes(texto);
      const k = antes.ok ? antes.constantes.get(c.chave) : undefined;
      const saida = trocarValor(texto, c.chave, novo);
      const depois = JSON.parse(novo) as Valor;
      if (k?.valor !== undefined && k.valor !== depois) gravados.set(id(projetoId, c.chave), { antes: k.valor, depois });
      return saida;
    });
    if (!achou) throw new ErroAjuste("Não consegui abrir o ajustes.js. Ele precisa existir, em UTF-8, dentro do projeto.");
  }

  return { estado, mudar, dispensar: (projetoId: string, chave: string) => void gravados.delete(id(projetoId, chave)) };
}
