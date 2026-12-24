// A aula ao vivo: slides gerados do conteúdo, quem conduz, quem acompanha, o voto e o resumo.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { ErroDeConteudo, gravarConteudo, lerConteudo, PASTA_DO_CONTEUDO } from "@funcode/db/conteudo";
import { conferirSlide, LIMITE, partirCodigo, quebrar, semSegredo, type Slide } from "@funcode/db/roteiro";
import { montarTurma, type Navegador } from "./aula-apoio";

const lido = lerConteudo();
const copias: string[] = [];
afterAll(() => copias.forEach((c) => rmSync(c, { recursive: true, force: true })));

function copia(arquivo: string, mudar: (texto: string) => string) {
  const pasta = mkdtempSync(path.join(tmpdir(), "funcode-slides-"));
  copias.push(pasta);
  cpSync(PASTA_DO_CONTEUDO, pasta, { recursive: true });
  const caminho = path.join(pasta, arquivo);
  const antes = readFileSync(caminho, "utf8").replaceAll("\r\n", "\n");
  const depois = mudar(antes);
  expect(depois, arquivo).not.toBe(antes);
  writeFileSync(caminho, depois);
  return pasta;
}
const errosDe = (pasta: string) => {
  try {
    lerConteudo(pasta);
  } catch (e) {
    return (e as ErroDeConteudo).erros.join("\n");
  }
  return "";
};

describe("slides gerados de conteudo/semanas", () => {
  test("as 12 semanas viram roteiro, e cada slide tem título e cabe", () => {
    expect(lido.map((s) => s.numero)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    for (const s of lido) {
      expect(s.roteiro.length, `semana ${s.numero}`).toBeGreaterThan(8);
      expect(s.roteiro[0]!.tipo).toBe("abertura");
      expect(s.roteiro.at(-1)!.tipo).toBe("fechamento");
      for (const slide of s.roteiro) expect(conferirSlide(slide), `semana ${s.numero}: ${slide.titulo}`).toEqual([]);
    }
  });

  test("a semana 1 usa todos os tipos e segue os momentos da aula presencial", () => {
    const roteiro = lido[0]!.roteiro;
    expect([...new Set(roteiro.map((s) => s.tipo))].sort()).toEqual(["abertura", "codigo", "fechamento", "ideia", "passos", "votacao"]);
    expect([...new Set(roteiro.map((s) => s.momento))]).toEqual(["Abertura", "Teoria 1", "Prática 1", "Teoria 2", "Intervalo", "Prática 2", "Teoria 3 e prática", "Mostrar"]);
    const votacoes = roteiro.filter((s) => s.votacao);
    expect(votacoes).toHaveLength(4);
    // A certa continua a mesma do exercício, e não fica sempre no primeiro lugar.
    for (const { votacao } of votacoes) {
      const e = lido[0]!.exercicios.find((x) => x.enunciado === votacao!.pergunta)!;
      expect(votacao!.opcoes[votacao!.correta]).toBe((e as { correta: string }).correta);
    }
    expect(new Set(votacoes.map((s) => s.votacao!.correta)).size).toBeGreaterThan(1);
    expect(roteiro.flatMap((s) => s.missao ?? [])).toEqual(["s01-m1", "s01-m2"]);
    const publico = JSON.stringify(roteiro.map(semSegredo));
    expect(publico).not.toMatch(/"notas"|"resposta"|"correta"|"explicacao"|Só avance|Leve pronto/);
  });

  test.each([
    ["texto longo demais", "02.md", (t: string) => t.replace("4. O navegador monta a página.", `4. ${"palavra ".repeat(40)}`), /02\.md \(slides\).*item de lista longo demais/],
    ["slide sem título", "02.md", (t: string) => t.replace("### Front-end e back-end", "###  "), /02\.md \(slides\).*slide sem título/],
    ["código que não cabe", "02.md", (t: string) => t.replace("### Front-end e back-end\n", `### Front-end e back-end\n\n\`\`\`js\n${"x".repeat(400)}\n\`\`\`\n`), /código não cabe/],
    ["momento que não está na tabela", "01/aula.json", (t: string) => t.replace('"Intervalo"', '"Lanche"'), /o momento "Lanche" não está na tabela/],
    ["referência que não existe", "01/aula.json", (t: string) => t.replace('"s01-e1"', '"s01-e99"'), /não existe o exercício "s01-e99"/],
    ["teoria nova fora do plano", "01.md", (t: string) => t.replace("## Aula presencial", "### Assunto novo\n\nTexto.\n\n## Aula presencial"), /a teoria "Assunto novo" ficou de fora/],
  ])("falha com mensagem clara: %s", (_, arquivo, mudar, mensagem) => {
    expect(errosDe(copia(arquivo, mudar))).toMatch(mensagem);
  });

  test("código é dividido sem perder nem inventar linha, e cada parte cabe", () => {
    const codigo = Array.from({ length: 30 }, (_, i) => `linha ${i} {\n  faz(${i});\n}`).join("\n");
    const partes = partirCodigo(codigo);
    expect(partes.join("\n")).toBe(codigo);
    for (const p of partes) expect(quebrar(p).length).toBeLessThanOrEqual(LIMITE.linhasDeCodigo);
    const longa = `0 3 * * * ${"comando && ".repeat(16)}fim`;
    const quebrada = quebrar(longa);
    expect(quebrada.map((l) => l.texto.trim()).join(" ")).toBe(longa);
    for (const l of quebrada) expect(l.texto.length).toBeLessThanOrEqual(LIMITE.colunasDeCodigo);
  });
});

describe("a aula no portal", () => {
  let t: Awaited<ReturnType<typeof montarTurma>>;
  let professor: Navegador;
  let outraAba: Navegador;
  const alunos: Navegador[] = [];
  let mandar: ReturnType<typeof t.comandoDe>;
  let sessao = "";
  let votacao = 0;

  beforeAll(async () => {
    t = await montarTurma(3);
    professor = await t.entrar("prof@exemplo.test");
    outraAba = await t.entrar("prof@exemplo.test");
    for (const a of t.alunos) alunos.push(await t.entrar(a.email));
    mandar = t.comandoDe(professor);
    votacao = lido[0]!.roteiro.findIndex((s) => s.votacao) + 1;
  });
  afterAll(() => t?.parar());

  const doAluno = async (n: Navegador, resto = "") => (await n.pedir(`/api/aula/${t.encontro}${resto}`)).json();
  const votar = async (n: Navegador, opcao: unknown, passo = votacao) => (await n.json(`/api/aula/${t.encontro}/voto`, { sessao, passo, opcao })).status;
  const ir = (de: number, para: number) => mandar({ acao: "ir", sessao, de, para });

  test("o seed repetido não muda nada", async () => {
    const antes = await t.banco.scriptStep.findMany({ orderBy: { id: "asc" } });
    expect((await gravarConteudo(t.banco, lido)).mudancas).toBe(0);
    expect(await t.banco.scriptStep.findMany({ orderBy: { id: "asc" } })).toEqual(antes);
    expect(await t.banco.lessonScript.count()).toBe(12);
  });

  test("antes de começar, o celular espera", async () => {
    expect(await doAluno(alunos[0]!)).toEqual({ situacao: "aguardando" });
    expect(await votar(alunos[0]!, 0)).toBe(409);
  });

  test("clique duplo e duas abas não criam duas sessões nem pulam slide", async () => {
    const estados = await Promise.all([professor, outraAba, professor, outraAba, professor].map((n) => t.comandoDe(n)({ acao: "comecar", semana: 1 })));
    expect(await t.banco.liveSession.count()).toBe(1);
    sessao = estados[0].sessao;
    expect(new Set(estados.map((e) => e.sessao))).toEqual(new Set([sessao]));
    await Promise.all([professor, outraAba, professor, outraAba].map((n) => t.comandoDe(n)({ acao: "ir", sessao, de: 1, para: 2 })));
    expect((await ir(1, 2)).passo).toBe(2);
    // Fora do roteiro e partindo de onde a aula não está: nada.
    for (const [de, para] of [[2, 0], [2, 999], [1, 3], [2, 2.5]]) expect((await ir(de!, para!)).passo, `${de} para ${para}`).toBe(2);
  });

  test("o celular segue, revê o que passou e não vê o que vem", async () => {
    await ir(2, 3);
    expect(await doAluno(alunos[0]!)).toMatchObject({ situacao: "ao-vivo", passo: 3, maior: 3, n: 3, total: lido[0]!.roteiro.length });
    expect(await doAluno(alunos[0]!, "?passo=1")).toMatchObject({ passo: 3, n: 1 });
    for (const q of ["?passo=9", "?passo=0", "?passo=abc", "?passo=1.5"]) expect((await doAluno(alunos[0]!, q)).n, q).toBe(3);
    await ir(3, 1);
    expect(await doAluno(alunos[0]!, "?passo=3")).toMatchObject({ passo: 1, maior: 3, n: 3 });
    await ir(1, 3);
  });

  test("a marca de versão responde 304 quando nada mudou", async () => {
    const um = await alunos[0]!.pedir(`/api/aula/${t.encontro}`);
    const etag = um.headers.get("etag")!;
    const igual = await alunos[0]!.pedir(`/api/aula/${t.encontro}`, { headers: { "If-None-Match": etag } });
    expect([igual.status, await igual.text()]).toEqual([304, ""]);
    await ir(3, votacao);
    expect((await alunos[0]!.pedir(`/api/aula/${t.encontro}`, { headers: { "If-None-Match": etag } })).status).toBe(200);
  });

  test("voto: só aberta, uma opção que existe e uma vez por pessoa", async () => {
    expect((await doAluno(alunos[0]!)).votacao).toEqual({ situacao: "esperando", votos: 0, meuVoto: null });
    expect(await votar(alunos[0]!, 0)).toBe(409);
    await mandar({ acao: "abrir-votacao", sessao, passo: votacao });
    await mandar({ acao: "abrir-votacao", sessao, passo: votacao });
    expect(await t.banco.votacao.count()).toBe(1);
    for (const opcao of [-1, 3, 1.5, null, "um"]) expect(await votar(alunos[0]!, opcao), String(opcao)).toBe(400);
    expect(await votar(alunos[0]!, 0, votacao + 1)).toBe(409);
    // Dez toques ao mesmo tempo: um voto.
    const toques = await Promise.all(Array.from({ length: 10 }, (_, i) => votar(alunos[0]!, i % 3)));
    expect(toques.filter((s) => s === 200)).toHaveLength(1);
    expect(toques.filter((s) => s !== 200)).toEqual(Array(9).fill(409));
    expect(await votar(alunos[1]!, 1)).toBe(200);
    expect(await t.banco.voto.count()).toBe(2);
  });

  test("os números só saem para a turma quando a votação encerra, e o professor vê só totais", async () => {
    const aberta = (await doAluno(alunos[1]!)).votacao;
    expect(aberta).toEqual({ situacao: "aberta", votos: 0, meuVoto: 1 });
    const telao = await (await professor.pedir(`/api/aula/${t.encontro}/telao`)).json();
    expect(telao.votacao).toEqual({ situacao: "aberta", votos: 2, meuVoto: null });
    const mesa = await mandar({ acao: "abrir-votacao", sessao, passo: votacao });
    expect(mesa.votacoes).toEqual([{ passo: votacao, aberta: true, totais: [expect.any(Number), expect.any(Number), expect.any(Number)] }]);
    expect(JSON.stringify(mesa)).not.toMatch(/Aluno Numero|userId/);
    await mandar({ acao: "encerrar-votacao", sessao, passo: votacao });
    const fechada = (await doAluno(alunos[2]!)).votacao;
    expect(fechada).toMatchObject({ situacao: "encerrada", votos: 2, meuVoto: null, correta: lido[0]!.roteiro[votacao - 1]!.votacao!.correta });
    expect(fechada.totais.reduce((a: number, b: number) => a + b, 0)).toBe(2);
    expect(await votar(alunos[2]!, 0)).toBe(409);
  });

  test("conteúdo novo no meio da aula não mexe na aula nem no histórico", async () => {
    const pasta = copia("01.md", (md) => md.replace("### O que a IA faz\n", "### O que a IA faz\n\nFrase nova do conteúdo.\n"));
    const antes = await doAluno(alunos[0]!);
    expect((await gravarConteudo(t.banco, lerConteudo(pasta))).mudancas).toBe(1);
    expect(await t.banco.lessonScript.count({ where: { ordem: 1 } })).toBe(2);
    expect(await t.banco.lessonScript.count({ where: { ordem: 1, ativo: true } })).toBe(1);
    expect(await doAluno(alunos[0]!)).toEqual(antes);
    expect((await gravarConteudo(t.banco, lerConteudo(pasta))).mudancas).toBe(0);
  });

  test("o professor fecha, reabre em outro navegador e está no mesmo slide; encerrar e retomar não duplica", async () => {
    await ir(votacao, votacao + 1);
    const novo = await t.entrar("prof@exemplo.test");
    expect(await (await novo.pedir(`/api/aula/${t.encontro}/professor`)).json()).toMatchObject({ situacao: "ao-vivo", sessao, passo: votacao + 1 });
    const pagina = await (await novo.pedir(`/professor/aula/${t.encontro}`)).text();
    expect(pagina).toContain("Só você vê");
    await mandar({ acao: "encerrar", sessao });
    expect(await doAluno(alunos[0]!)).toEqual({ situacao: "encerrada" });
    expect((await ir(votacao + 1, votacao + 2)).situacao).toBe("encerrada");
    const depois = await t.comandoDe(novo)({ acao: "comecar", semana: 1 });
    expect([depois.sessao, depois.passo, await t.banco.liveSession.count()]).toEqual([sessao, votacao + 1, 1]);
  });

  test("aula esquecida aberta vence e vira resumo", async () => {
    await t.banco.liveSession.update({ where: { id: sessao }, data: { iniciadaEm: new Date(Date.now() - 13 * 3_600_000) } });
    expect(await doAluno(alunos[0]!)).toEqual({ situacao: "encerrada" });
    await t.comandoDe(professor)({ acao: "comecar", semana: 1 });
    expect(await doAluno(alunos[0]!)).toMatchObject({ situacao: "ao-vivo", sessao });
    await mandar({ acao: "encerrar", sessao });
  });

  test("o resumo tem o que foi visto, a certa e o que fazer em casa, inclusive para quem faltou", async () => {
    const roteiro = lido[0]!.roteiro;
    const faltou = (await (await alunos[2]!.pedir(`/app/aula/${t.encontro}`)).text()).replaceAll("<!-- -->", "");
    for (const texto of ["Para fazer em casa", "O que vimos na aula", "Resposta certa", "Prática da semana", "Pronto quando", roteiro[votacao - 1]!.votacao!.pergunta]) expect(faltou, texto).toContain(texto);
    expect(faltou).not.toContain("Seu voto");
    // Nada além de onde a aula chegou, e nada do professor.
    expect(faltou).not.toContain("Como são os comandos");
    expect(faltou).not.toMatch(/Só avance quando|Leve pronto|Se a turma travar/);
    expect(await (await alunos[1]!.pedir(`/app/aula/${t.encontro}`)).text()).toContain("Seu voto");
    expect(await (await alunos[0]!.pedir("/app/turma")).text()).toContain("Ver o resumo da aula");
  });

  test("as telas sem anotação não levam anotação", async () => {
    await mandar({ acao: "comecar", semana: 1 });
    const notas = (lido[0]!.roteiro as Slide[]).flatMap((s) => s.notas ?? []).map((n) => n.slice(0, 30));
    expect(notas.length).toBeGreaterThan(8);
    for (const [n, caminho] of [[professor, `/professor/aula/${t.encontro}/telao`], [professor, `/api/aula/${t.encontro}/telao`], [alunos[0]!, `/app/aula/${t.encontro}`], [alunos[0]!, `/api/aula/${t.encontro}`], [alunos[0]!, `/api/aula/${t.encontro}?passo=1`]] as const) {
      const corpo = await (await n.pedir(caminho)).text();
      for (const nota of notas) expect(corpo, `${caminho}: ${nota}`).not.toContain(nota);
    }
  });
});
