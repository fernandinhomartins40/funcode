// Os slides da aula, gerados de conteudo/semanas. O texto continua escrito uma vez só: no `NN.md`, nas lições e nas
// missões. Este arquivo só lê, monta e confere se cada slide cabe no telão. Não usa nada do Node: a tela também o usa.
import type { Exercicio, Missao } from "@funcode/contratos";

export type Trecho =
  | { tipo: "texto"; texto: string }
  | { tipo: "lista"; itens: string[]; numerada?: boolean; inicio?: number; marcar?: boolean }
  | { tipo: "tabela"; cabeca: string[]; linhas: string[][] }
  | { tipo: "codigo"; linguagem: string; codigo: string }
  | { tipo: "pedido"; titulo: string; texto: string };

export type Votacao = { pergunta: string; codigo: string | null; opcoes: string[]; correta: number; explicacao: string };

export type TipoDeSlide = "abertura" | "ideia" | "codigo" | "passos" | "votacao" | "fechamento";

export type Slide = {
  tipo: TipoDeSlide;
  titulo: string;
  /** "2 de 3", quando o assunto ocupa mais de um slide. */
  parte?: string;
  /** O momento da aula presencial, da tabela do `NN.md`. */
  momento?: string;
  blocos: Trecho[];
  abertura?: { semana: number; etapa: string; projeto: string; entrega: string };
  votacao?: Votacao;
  /** Entra no "para fazer em casa" do resumo, mesmo que o professor não chegue até ele. */
  casa?: boolean;
  /** Missão do Codey que este slide pede. A tela da turma (A2) usa. */
  missao?: string;
  /** Só o professor vê. */
  notas?: string[];
  /** Resposta de uma pergunta para a turma: professor durante a aula, todos no resumo. */
  resposta?: string;
};

/** O que vai para o telão e para o celular: campo por campo, para nada do professor passar sem ser escolhido. */
export type SlidePublico = Pick<Slide, "tipo" | "titulo" | "parte" | "momento" | "blocos" | "abertura" | "casa"> & { votacao?: Pick<Votacao, "pergunta" | "codigo" | "opcoes"> };

export const semSegredo = ({ tipo, titulo, parte, momento, blocos, abertura, casa, votacao }: Slide): SlidePublico => ({
  tipo,
  titulo,
  parte,
  momento,
  blocos,
  abertura,
  casa,
  ...(votacao && { votacao: { pergunta: votacao.pergunta, codigo: votacao.codigo, opcoes: votacao.opcoes } }),
});

// ---------- O que cabe em um slide ----------

export const LIMITE = {
  titulo: 60,
  paragrafo: 420,
  item: 210,
  celula: 90,
  colunasDeCodigo: 72,
  linhasDeCodigo: 14,
  pergunta: 190,
  opcao: 90,
  linhasNaVotacao: 8,
  /** Altura útil do slide, em linhas de texto corrido. */
  altura: 9.6,
};

export type LinhaDeCodigo = { texto: string; continua: boolean };

/** Quebra o código para caber na largura, sem cortar nada: o resto desce com recuo e marcado como continuação. */
export function quebrar(codigo: string, colunas = LIMITE.colunasDeCodigo): LinhaDeCodigo[] {
  return codigo.split("\n").flatMap((linha) => {
    const recuo = " ".repeat(Math.min(linha.length - linha.trimStart().length + 4, colunas / 2));
    const saida: LinhaDeCodigo[] = [];
    let resto = linha;
    let continua = false;
    for (;;) {
      const prefixo = continua ? recuo : "";
      const cabe = colunas - prefixo.length;
      if (resto.length <= cabe) return [...saida, { texto: prefixo + resto, continua }];
      const espaco = resto.lastIndexOf(" ", cabe);
      // Sem um espaço em um lugar razoável, corta na coluna.
      const corte = espaco > cabe / 2 ? espaco : cabe;
      saida.push({ texto: prefixo + resto.slice(0, corte).trimEnd(), continua });
      resto = resto.slice(corte).trimStart();
      continua = true;
    }
  });
}

const linhas = (texto: string, porLinha: number) => Math.max(1, Math.ceil(texto.replace(/\*\*|`/g, "").length / porLinha));

export function altura(b: Trecho): number {
  switch (b.tipo) {
    case "texto":
      return linhas(b.texto, 66) + 0.4;
    case "lista":
      return b.itens.reduce((s, i) => s + linhas(i, 60) + 0.35, 0.2);
    case "tabela":
      return [b.cabeca, ...b.linhas].reduce((s, l) => s + Math.max(...l.map((c) => linhas(c, Math.floor(58 / l.length)))) + 0.45, 0.2);
    case "codigo":
      return quebrar(b.codigo).length * 0.62 + 0.9;
    case "pedido":
      return b.texto.split("\n").reduce((s, l) => s + linhas(l, 66), 1.6);
  }
}

/** Divide o código em partes que cabem: primeiro nas linhas em branco, depois onde um bloco começa. */
export function partirCodigo(codigo: string, maximo = LIMITE.linhasDeCodigo): string[] {
  const cabe = (l: string[]) => quebrar(l.join("\n")).length <= maximo;
  const cortar = (l: string[], recuo: number): string[][] => {
    if (cabe(l)) return [l];
    const pedacos: string[][] = [];
    for (const [i, linha] of l.entries()) {
      const abre = i > 0 && linha.trim() !== "" && linha.length - linha.trimStart().length <= recuo && !/^\s*[)}\]<]/.test(linha) && (recuo >= 0 || l[i - 1]!.trim() === "");
      if (abre || !pedacos.length) pedacos.push([linha]);
      else pedacos.at(-1)!.push(linha);
    }
    const menores = pedacos.flatMap((p) => (recuo < 6 ? cortar(p, recuo < 0 ? 0 : recuo + 2) : [p]));
    // Junta de volta o que couber no mesmo slide.
    return menores.reduce<string[][]>((juntos, p) => {
      const ultimo = juntos.at(-1);
      if (ultimo && cabe([...ultimo, ...p])) ultimo.push(...p);
      else juntos.push([...p]);
      return juntos;
    }, []);
  };
  return cortar(codigo.replace(/\s+$/, "").split("\n"), -1).map((p) => p.join("\n").replace(/^\n+|\s+$/g, ""));
}

/** Distribui os trechos em slides. Lista e tabela podem continuar no slide seguinte; o código é dividido antes. */
export function paginar(blocos: Trecho[]): Trecho[][] {
  const paginas: Trecho[][] = [[]];
  let usado = 0;
  const por = (b: Trecho) => {
    if (usado > 0 && usado + altura(b) > LIMITE.altura) {
      paginas.push([]);
      usado = 0;
    }
    paginas.at(-1)!.push(b);
    usado += altura(b);
  };
  for (const b of blocos) {
    if (b.tipo === "codigo") {
      let pedacos = partirCodigo(b.codigo);
      // Uma frase de entrada não fica sozinha no slide se o começo do código couber junto sem gerar slide a mais.
      const sobra = Math.floor((LIMITE.altura - usado - 0.9) / 0.62);
      if (usado > 0 && sobra >= 6 && usado + altura({ ...b, codigo: pedacos[0]! }) > LIMITE.altura) {
        const menores = partirCodigo(b.codigo, sobra);
        if (menores.length <= pedacos.length) pedacos = menores;
      }
      for (const codigo of pedacos) por({ ...b, codigo });
    } else if (b.tipo === "lista" || b.tipo === "tabela") {
      const itens = b.tipo === "lista" ? b.itens : b.linhas;
      const com = (de: number, ate: number): Trecho => (b.tipo === "lista" ? { ...b, itens: b.itens.slice(de, ate), ...(b.numerada && { inicio: (b.inicio ?? 1) + de }) } : { ...b, linhas: b.linhas.slice(de, ate) });
      if (altura(b) <= LIMITE.altura) por(b);
      else {
        let de = 0;
        for (let i = 1; i <= itens.length; i++) {
          if (i === itens.length || altura(com(de, i + 1)) > LIMITE.altura) {
            por(com(de, i));
            de = i;
          }
        }
      }
    } else por(b);
  }
  return paginas.filter((p) => p.length);
}

/** O que está errado em um slide, em palavras. Vazio: pode ir para o telão. */
export function conferirSlide(s: Slide): string[] {
  const erros: string[] = [];
  const longo = (o: string, texto: string, maximo: number) => texto.length > maximo && erros.push(`${o} longo demais (${texto.length} letras, o limite é ${maximo}): "${texto.slice(0, 50)}..."`);
  if (!s.titulo.trim()) erros.push("slide sem título");
  longo("título", s.titulo, LIMITE.titulo);
  for (const b of s.blocos) {
    if (b.tipo === "texto") longo("parágrafo", b.texto, LIMITE.paragrafo);
    if (b.tipo === "lista") b.itens.forEach((i) => longo("item de lista", i, LIMITE.item));
    if (b.tipo === "tabela") [b.cabeca, ...b.linhas].flat().forEach((c) => longo("célula de tabela", c, LIMITE.celula));
    if (b.tipo === "codigo") {
      const n = quebrar(b.codigo).length;
      if (n > LIMITE.linhasDeCodigo) erros.push(`código não cabe: ${n} linhas seguidas, o limite é ${LIMITE.linhasDeCodigo}. Separe com uma linha em branco. Começa em "${b.codigo.split("\n")[0]}"`);
      const enorme = b.codigo.split("\n").find((l) => quebrar(l).length > 4);
      if (enorme) erros.push(`código não cabe: uma linha com ${enorme.length} letras`);
    }
  }
  if (s.votacao) {
    longo("pergunta da votação", s.votacao.pergunta, LIMITE.pergunta);
    s.votacao.opcoes.forEach((o) => longo("opção da votação", o, LIMITE.opcao));
    if (s.votacao.opcoes.length > 4) erros.push("votação com mais de 4 opções");
    if (s.votacao.codigo && quebrar(s.votacao.codigo).length > LIMITE.linhasNaVotacao) erros.push(`código não cabe na votação: o limite é ${LIMITE.linhasNaVotacao} linhas`);
  } else if (s.blocos.reduce((t, b) => t + altura(b), 0) > LIMITE.altura + 0.5) erros.push("texto demais para um slide só");
  return erros;
}

// ---------- Leitura do NN.md ----------

export type Momento = { de: string; ate: string; nome: string; faz: string };

export type Semana = {
  numero: number;
  titulo: string;
  etapa: string;
  projeto: string;
  entrega: string;
  saiFazendo: string[];
  teoria: { titulo: string; blocos: Trecho[] }[];
  aula: { levePronto?: string; antesDoDia?: string; seTravar?: string; soAvance?: string; momentos: Momento[] };
  facaAgora: Map<string, string>;
  pratica: string[];
  desafio?: string;
  exercicios: { pergunta: string; resposta: string }[];
  prontoQuando: string[];
};

/** Divide nos títulos de um nível, sem se confundir com "#" de dentro de um código. */
function secoes(texto: string, marca: string) {
  const saida: { titulo: string; corpo: string[] }[] = [];
  let cercado = false;
  for (const linha of texto.split("\n")) {
    if (linha.startsWith("```")) cercado = !cercado;
    if (!cercado && linha.startsWith(`${marca} `)) saida.push({ titulo: linha.slice(marca.length + 1).trim(), corpo: [] });
    else saida.at(-1)?.corpo.push(linha);
  }
  return saida.map((s) => ({ titulo: s.titulo, corpo: s.corpo.join("\n") }));
}

const celulas = (linha: string) => linha.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));

/** Parágrafos, listas, tabelas e código. */
function trechos(texto: string): Trecho[] {
  const saida: Trecho[] = [];
  const l = texto.split("\n");
  for (let i = 0; i < l.length; i++) {
    const linha = l[i]!;
    if (!linha.trim()) continue;
    if (linha.startsWith("```")) {
      const codigo: string[] = [];
      while (++i < l.length && !l[i]!.startsWith("```")) codigo.push(l[i]!);
      saida.push({ tipo: "codigo", linguagem: linha.slice(3).trim(), codigo: codigo.join("\n") });
    } else if (linha.startsWith("|")) {
      const tabela = [linha];
      while (l[i + 1]?.startsWith("|")) tabela.push(l[++i]!);
      saida.push({ tipo: "tabela", cabeca: celulas(tabela[0]!), linhas: tabela.slice(2).map(celulas) });
    } else if (/^(- |\d+\. )/.test(linha)) {
      const numerada = /^\d/.test(linha);
      const itens = [linha.replace(/^(- |\d+\. )/, "")];
      while (/^(- |\d+\. )/.test(l[i + 1] ?? "")) itens.push(l[++i]!.replace(/^(- |\d+\. )/, ""));
      saida.push({ tipo: "lista", itens, ...(numerada && { numerada }) });
    } else {
      const paragrafo = [linha.trim()];
      while (l[i + 1]?.trim() && !/^(```|\||- |\d+\. )/.test(l[i + 1]!)) paragrafo.push(l[++i]!.trim());
      saida.push({ tipo: "texto", texto: paragrafo.join(" ") });
    }
  }
  return saida;
}

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function lerSemana(numero: number, md: string, erro: (mensagem: string) => void): Semana {
  const texto = md.replaceAll("\r\n", "\n");
  const partes = secoes(texto, "##");
  const parte = (comeco: string) => {
    const achada = partes.find((p) => p.titulo.startsWith(comeco));
    if (!achada) erro(`falta a seção "## ${comeco}"`);
    return achada?.corpo ?? "";
  };
  const campo = (nome: string, onde = texto) => new RegExp(`^\\*\\*${nome}:\\*\\*\\s*(.+)$`, "m").exec(onde)?.[1]?.trim();
  const obrigatorio = (nome: string) => campo(nome) ?? (erro(`falta a linha "**${nome}:**"`), "");
  const itens = (corpo: string, marca: RegExp) => corpo.split("\n").flatMap((l) => (marca.test(l) ? [l.replace(marca, "").trim()] : []));

  const presencial = parte("Aula presencial");
  const momentos = itens(presencial, /^(?=\| *\d)/).map((l) => {
    const [tempo = "", nome = "", faz = ""] = celulas(l);
    const [de = "", ate = ""] = tempo.split(" a ");
    return { de, ate, nome, faz };
  });
  if (!momentos.length) erro("a tabela da aula presencial está vazia");

  const facaAgora = new Map<string, string>();
  for (const video of secoes(parte("Aula online"), "###")) {
    const faca = /^\*\*Faça agora[^:]*:\*\*\s*(.+)$/m.exec(video.corpo)?.[1];
    if (faca) facaAgora.set(video.titulo.split(" ")[0]!, maiuscula(faca.trim()));
  }
  const pratica = parte("Prática da semana");

  return {
    numero,
    titulo: /^# Semana \d+: (.+)$/m.exec(texto)?.[1]?.trim() ?? (erro('falta o título "# Semana N: ..."'), ""),
    etapa: obrigatorio("Etapa"),
    projeto: obrigatorio("Projeto"),
    entrega: obrigatorio("Entrega"),
    saiFazendo: itens(parte("O que o aluno sai fazendo"), /^- /),
    teoria: secoes(parte("Teoria"), "###").map((s) => ({ titulo: s.titulo, blocos: trechos(s.corpo) })),
    aula: {
      levePronto: campo("Leve pronto", presencial),
      antesDoDia: campo("Antes do dia", presencial),
      seTravar: campo("Se a turma travar", presencial),
      soAvance: campo("Só avance quando", presencial),
      momentos,
    },
    facaAgora,
    pratica: itens(pratica, /^\d+\. /),
    desafio: campo("Desafio", pratica),
    exercicios: itens(parte("Exercícios"), /^\d+\. /).map((l) => {
      const [pergunta = "", resposta = ""] = l.split(/\s*\*\*Resposta(?: esperada)?:\*\*\s*/);
      if (!resposta) erro(`exercício sem "**Resposta:**": "${l.slice(0, 40)}..."`);
      return { pergunta, resposta: maiuscula(resposta) };
    }),
    prontoQuando: itens(parte("Pronto quando"), /^- \[ \] /),
  };
}

// ---------- Montagem ----------

/**
 * `conteudo/semanas/NN/aula.json`, quando existe, diz a ordem dos slides em cada momento da aula. Só aponta para o
 * que já está escrito; nunca repete texto. Sem o arquivo, a ordem sai do próprio `NN.md`.
 */
export type Parada =
  | "abertura"
  | "objetivos"
  | "intervalo"
  | "pratica"
  | "exercicios"
  | "pronto"
  | { teoria: string }
  | { licao: string; secao: string }
  | { votacao: string }
  | { missao: string }
  | { facaAgora: string };
export type Plano = { momentos: { nome: string; slides: Parada[] }[] };

type LicaoLida = {
  id: string;
  blocos: ({ tipo: string } & Record<string, unknown>)[];
};
export type Fontes = { licoes: LicaoLida[]; exercicios: Exercicio[]; missoes: Missao[] };

/** Ordem das opções na votação: fixa para todos, sem deixar a certa sempre no mesmo lugar. */
function embaralhar(opcoes: string[], semente: string) {
  const peso = (s: string) => [...`${semente}|${s}`].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0), 2166136261);
  return [...opcoes].sort((a, b) => peso(a) - peso(b));
}

/** Os trechos de uma lição que vêm depois de um `titulo`, até o próximo. */
function trechosDaLicao(licao: LicaoLida, secao: string): Trecho[] | null {
  const de = licao.blocos.findIndex((b) => b.tipo === "titulo" && b.texto === secao);
  if (de < 0) return null;
  const resto = licao.blocos.slice(de + 1);
  const ate = resto.findIndex((b) => b.tipo === "titulo");
  return (ate < 0 ? resto : resto.slice(0, ate)).flatMap((b): Trecho[] => {
    if (b.tipo === "texto" || b.tipo === "dica") return [{ tipo: "texto", texto: b.texto as string }];
    if (b.tipo === "lista" || b.tipo === "codigo" || b.tipo === "pedido") return [b as unknown as Trecho];
    return [];
  });
}

function emSlides(titulo: string, blocos: Trecho[], mais: Partial<Slide> = {}): Slide[] {
  const paginas = paginar(blocos);
  return paginas.map((b, i) => ({
    tipo: b.some((t) => t.tipo === "codigo") ? "codigo" : "ideia",
    titulo,
    blocos: b,
    ...(paginas.length > 1 && { parte: `${i + 1} de ${paginas.length}` }),
    ...mais,
  }));
}

export function montarRoteiro(semana: Semana, fontes: Fontes, plano: Plano | null, erro: (mensagem: string) => void): Slide[] {
  const { aula } = semana;
  const usadas = new Set<string>();

  const parada = (p: Parada, momento?: Momento): Slide[] => {
    if (p === "abertura")
      return [{ tipo: "abertura", titulo: semana.titulo, blocos: [], abertura: { semana: semana.numero, etapa: semana.etapa, projeto: maiuscula(semana.projeto), entrega: maiuscula(semana.entrega) } }];
    if (p === "objetivos") return emSlides("O que você sai fazendo", [{ tipo: "lista", itens: semana.saiFazendo }], { tipo: "passos" });
    if (p === "intervalo") {
      const minutos = momento ? emMinutos(momento.ate) - emMinutos(momento.de) : 0;
      return [{ tipo: "ideia", titulo: "Intervalo", blocos: [{ tipo: "texto", texto: minutos > 0 ? `Voltamos em ${minutos} minutos.` : "Voltamos já." }] }];
    }
    if (p === "pratica")
      return emSlides(
        "Prática da semana",
        [{ tipo: "lista", numerada: true, itens: semana.pratica }, ...(semana.desafio ? [{ tipo: "texto", texto: `**Desafio:** ${semana.desafio}` } as const] : [])],
        { tipo: "passos", casa: true },
      );
    if (p === "exercicios")
      return semana.exercicios.map((e, i) => ({
        tipo: "ideia",
        titulo: "Para a turma responder",
        blocos: [{ tipo: "texto", texto: e.pergunta }],
        resposta: e.resposta,
        ...(semana.exercicios.length > 1 && { parte: `${i + 1} de ${semana.exercicios.length}` }),
      }));
    if (p === "pronto") return emSlides("Pronto quando", [{ tipo: "lista", marcar: true, itens: semana.prontoQuando }], { tipo: "fechamento", casa: true, ...(aula.soAvance && { notas: [`Só avance quando: ${aula.soAvance}`] }) });
    if ("teoria" in p) {
      const t = semana.teoria.find((x) => x.titulo === p.teoria);
      if (!t) return (erro(`não existe a teoria "${p.teoria}"`), []);
      usadas.add(t.titulo);
      return emSlides(t.titulo, t.blocos);
    }
    if ("licao" in p) {
      const licao = fontes.licoes.find((l) => l.id === p.licao);
      const blocos = licao && trechosDaLicao(licao, p.secao);
      if (!blocos?.length) return (erro(`não existe o trecho "${p.secao}" na lição "${p.licao}"`), []);
      return emSlides(p.secao, blocos);
    }
    if ("votacao" in p) {
      const e = fontes.exercicios.find((x) => x.id === p.votacao);
      if (!e) return (erro(`não existe o exercício "${p.votacao}"`), []);
      if (e.tipo !== "preveja-o-resultado" && e.tipo !== "complete") return (erro(`o exercício "${e.id}" (${e.tipo}) não tem opções para votar`), []);
      const opcoes = embaralhar(e.opcoes, e.id);
      return [{ tipo: "votacao", titulo: "Votação", blocos: [], votacao: { pergunta: e.enunciado, codigo: e.codigo, opcoes, correta: opcoes.indexOf(e.correta), explicacao: e.explicacao } }];
    }
    if ("missao" in p) {
      const m = fontes.missoes.find((x) => x.id === p.missao);
      if (!m) return (erro(`não existe a missão "${p.missao}"`), []);
      return emSlides(m.titulo, [{ tipo: "lista", numerada: true, itens: m.passos.map((x) => x.titulo) }], { tipo: "passos", missao: m.id });
    }
    const faca = semana.facaAgora.get(p.facaAgora);
    if (!faca) return (erro(`não existe o "Faça agora" de "${p.facaAgora}"`), []);
    return [{ tipo: "passos", titulo: "Faça agora", blocos: [{ tipo: "texto", texto: faca }] }];
  };

  const nota = (m: Momento) => `${m.de} a ${m.ate}, ${m.nome}: ${m.faz}`;
  const antes = [aula.levePronto && `Leve pronto: ${aula.levePronto}`, aula.antesDoDia && `Antes do dia: ${aula.antesDoDia}`].filter((x): x is string => !!x);
  const anotar = (s: Slide, notas: string[]) => (s.notas = [...notas, ...(s.notas ?? [])]);
  let slides: Slide[];

  if (plano) {
    let jaTravou = false;
    slides = plano.momentos.flatMap(({ nome, slides: paradas }) => {
      const momento = aula.momentos.find((m) => m.nome === nome);
      if (!momento) return (erro(`o momento "${nome}" não está na tabela da aula presencial`), []);
      const feitos = paradas.flatMap((p) => parada(p, momento)).map((s) => ({ ...s, momento: nome }));
      if (feitos[0]) {
        const notas = [nota(momento)];
        if (!jaTravou && nome.startsWith("Prática") && aula.seTravar) {
          notas.push(`Se a turma travar: ${aula.seTravar}`);
          jaTravou = true;
        }
        anotar(feitos[0], notas);
      }
      return feitos;
    });
    for (const t of semana.teoria) if (!usadas.has(t.titulo)) erro(`a teoria "${t.titulo}" ficou de fora`);
  } else {
    const ordem: Parada[] = ["abertura", "objetivos", ...semana.teoria.map((t) => ({ teoria: t.titulo })), "pratica", "exercicios", "pronto"];
    slides = ordem.flatMap((p) => parada(p));
    // Sem um plano dizendo onde cada slide entra, a tabela inteira fica nas notas do primeiro.
    if (slides[0]) anotar(slides[0], aula.momentos.map(nota));
    const pratica = slides.find((s) => s.titulo === "Prática da semana");
    if (pratica && aula.seTravar) anotar(pratica, [`Se a turma travar: ${aula.seTravar}`]);
  }
  if (slides[0]) anotar(slides[0], antes);

  slides.forEach((s, i) => {
    for (const e of conferirSlide(s)) erro(`slide ${i + 1} (${s.titulo || "sem título"}): ${e}`);
  });
  return slides;
}

const emMinutos = (hora: string) => {
  const [h = 0, m = 0] = hora.split(":").map(Number);
  return h * 60 + m;
};
