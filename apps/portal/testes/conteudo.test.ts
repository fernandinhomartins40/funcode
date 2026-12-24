import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { ErroDeConteudo, gravarConteudo, lerConteudo, PASTA_DO_CONTEUDO } from "@funcode/db/conteudo";
import { navegadorDe, subirAmbiente } from "./ambiente";

const require = createRequire(import.meta.url);
const raiz = fileURLToPath(new URL("../../..", import.meta.url));
const db = path.join(raiz, "packages/db");
const lido = lerConteudo();
const semana1 = lido[0]!;

let amb: Awaited<ReturnType<typeof subirAmbiente>>;
let banco: PrismaClient;
const copias: string[] = [];

beforeAll(async () => {
  amb = await subirAmbiente();
  banco = new PrismaClient({ datasourceUrl: amb.env.DATABASE_URL });
});
afterAll(async () => {
  await banco?.$disconnect();
  await amb?.parar();
  for (const c of copias) rmSync(c, { recursive: true, force: true });
});

/** Cópia do conteúdo para estragar ou editar à vontade. */
function copia() {
  const pasta = mkdtempSync(path.join(tmpdir(), "funcode-conteudo-"));
  cpSync(PASTA_DO_CONTEUDO, pasta, { recursive: true });
  copias.push(pasta);
  const editar = (arquivo: string, mudar: (json: any) => void) => {
    const caminho = path.join(pasta, "01", arquivo);
    const json = JSON.parse(readFileSync(caminho, "utf8"));
    mudar(json);
    writeFileSync(caminho, JSON.stringify(json));
  };
  return { pasta, editar };
}
const errosDe = (pasta: string) => {
  try {
    lerConteudo(pasta);
  } catch (e) {
    return (e as ErroDeConteudo).erros;
  }
  return [];
};
/** Tudo o que o seed pode gravar. O `xmin` do Postgres muda em qualquer regravação, mesmo com o mesmo valor. */
async function foto() {
  const tabelas = ["courses", "modules", "lessons", "exercises", "missoes", "enrollments", "lesson_progress", "exercise_responses"];
  return Promise.all(tabelas.map((t) => banco.$queryRawUnsafe(`SELECT xmin::text AS x, t.* FROM "${t}" t ORDER BY id`)));
}
const seed = () => execFileSync(process.execPath, [path.join(db, "node_modules/tsx/dist/cli.mjs"), "prisma/seed.ts"], { cwd: db, env: amb.env, encoding: "utf8" });

describe("arquivos de conteúdo", () => {
  test("as 12 semanas batem com o plano de aula", () => {
    const plano = readFileSync(path.join(raiz, "docs/PLANO-DE-AULA.md"), "utf8").replace(/\r/g, "");
    const trechos = plano.split(/^### Semana /m).slice(1);
    expect(trechos).toHaveLength(12);
    for (const [i, trecho] of trechos.entries()) {
      const s = lido[i]!;
      expect(trecho.split("\n")[0]).toBe(`${s.numero}: ${s.titulo}`);
      // O plano fala do aluno; a tela fala com ele.
      expect(trecho.replace("de que o aluno gosta", "de que você gosta")).toContain(`**Projeto:** ${s.projeto}`);
      expect(trecho).toContain(`**Entrega:** ${s.entrega}`);
      expect(trecho).toContain(s.objetivos.map((o) => `- ${o}`).join("\n"));
    }
  });

  test("semana 1 completa; as outras sem lição", () => {
    expect(semana1.licoes.length).toBeGreaterThanOrEqual(4);
    expect(semana1.missoes.length).toBeGreaterThan(0);
    expect(new Set(semana1.exercicios.map((e) => e.tipo)).size).toBe(4);
    expect(lido.slice(1).flatMap((s) => [...s.licoes, ...s.exercicios, ...s.missoes])).toEqual([]);
  });

  test("arquivo inválido diz o arquivo e o campo", () => {
    const { pasta, editar } = copia();
    editar("s01-l2.json", (l) => ((l.blocos[0].texto = ""), (l.extra = 1)));
    editar("exercicios.json", (e) => (e[0].correta = "outra"));
    const erros = errosDe(pasta).join("\n");
    expect(erros).toMatch(/01\/s01-l2\.json: blocos\.0\.texto:/);
    expect(erros).toMatch(/01\/s01-l2\.json: \(raiz\):.*extra/);
    expect(erros).toMatch(/01\/exercicios\.json: 0\.correta:/);
  });

  test("referência quebrada, arquivo estranho e JSON ruim também param", () => {
    const { pasta, editar } = copia();
    editar("s01-l1.json", (l) => l.blocos.push({ tipo: "exercicio", id: "s01-e99" }));
    writeFileSync(path.join(pasta, "01", "licao-nova.json"), "{}");
    writeFileSync(path.join(pasta, "02", "semana.json"), "{");
    unlinkSync(path.join(pasta, "01", "s01-l5.json"));
    const erros = errosDe(pasta).join("\n");
    expect(erros).toContain('não existe o exercício "s01-e99"');
    expect(erros).toContain("01/licao-nova.json: (arquivo): nome não reconhecido");
    expect(erros).toContain("02/semana.json: (arquivo): não é um JSON válido");
    expect(erros).toContain('não existe o arquivo "s01-l5.json"');
  });
});

describe("seed no banco", () => {
  test("a migração deixa o banco igual ao esquema", () => {
    const saida = execFileSync(process.execPath, [require.resolve("prisma/build/index.js"), "migrate", "diff", "--from-url", amb.env.DATABASE_URL, "--to-schema-datamodel", "prisma/schema.prisma", "--script"], { cwd: db, env: amb.env, encoding: "utf8" });
    expect(saida).toContain("empty migration");
  });

  test("grava no curso fun-code sem publicar; a segunda vez não muda nada", async () => {
    expect(seed()).toContain("12 semanas, 5 lições, 8 exercícios e 2 missões");
    expect(await banco.course.findMany({ select: { slug: true, publicado: true } })).toEqual([{ slug: "fun-code", publicado: false }]);
    expect((await banco.module.findMany({ orderBy: { ordem: "asc" } })).map((m) => m.ordem)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const antes = await foto();
    expect(seed()).toContain("0 gravações");
    expect(await foto()).toEqual(antes);
  });

  test("erro no meio da gravação desfaz tudo", async () => {
    const { pasta, editar } = copia();
    editar("semana.json", (s) => (s.titulo = "Título que não pode ficar"));
    editar("exercicios.json", (e) => (e[5].linhaErrada = 4));
    const antes = await foto();
    await expect(gravarConteudo(banco, lerConteudo(pasta))).rejects.toThrow(/exercicios\.json: s01-e6: versao:/);
    expect(await foto()).toEqual(antes);
  });
});

describe("lição no portal", () => {
  const SENHA = "senha-de-teste-123";
  const e = (id: string) => semana1.exercicios.find((x) => x.id === id)!;
  let aluno: ReturnType<typeof navegadorDe>;
  let semAcesso: ReturnType<typeof navegadorDe>;
  let acao = "";

  async function criar(email: string) {
    const n = navegadorDe(amb.url, email);
    expect((await n.json("/api/cadastro", { nome: "Pessoa de Teste", email, senha: SENHA, confirmarSenha: SENHA, maior: true })).status).toBe(201);
    expect(await n.entrar(email, SENHA)).toBe(true);
    return n;
  }
  /** Chama a ação do servidor como o navegador chama. */
  async function responder(n: ReturnType<typeof navegadorDe>, licao: string, exercicio: string, resposta: unknown) {
    const r = await n.pedir(`/app/licao/${licao}`, {
      method: "POST",
      headers: { "Next-Action": acao, Accept: "text/x-component", "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify([licao, exercicio, resposta]),
    });
    const corpo = await r.text();
    const linha = corpo.split("\n").find((l) => /^\d+:\{"ok":/.test(l));
    return linha ? JSON.parse(linha.slice(linha.indexOf("{"))) : { status: r.status, corpo };
  }
  const pagina = async (n: ReturnType<typeof navegadorDe>, licao: string) => (await n.pedir(`/app/licao/${licao}`)).text();

  beforeAll(async () => {
    const chunks = fileURLToPath(new URL("../.next/static/chunks", import.meta.url));
    for (const nome of readdirSync(chunks, { recursive: true }) as string[]) {
      if (!nome.endsWith(".js")) continue;
      const m = /createServerReference\)\("([0-9a-f]+)",[^)]*"responderExercicio"\)/.exec(readFileSync(path.join(chunks, nome), "utf8"));
      if (m) acao = m[1]!;
    }
    expect(acao).not.toBe("");
    const curso = await banco.course.update({ where: { slug: "fun-code" }, data: { publicado: true } });
    aluno = await criar("aluna@exemplo.test");
    semAcesso = await criar("sem@exemplo.test");
    const plano = await banco.plan.create({ data: { nome: "Teste", slug: "teste", precoCentavos: 0, cursos: { create: { courseId: curso.id } } } });
    const u = await banco.user.findUniqueOrThrow({ where: { email: "aluna@exemplo.test" } });
    await banco.subscription.create({ data: { userId: u.id, planId: plano.id, status: "ATIVA", precoCentavos: 0, periodicidade: "UNICA", cicloFimEm: new Date(Date.now() + 86_400_000) } });
  });

  test("sem acesso ou sem sessão, a lição não abre nem aceita resposta", async () => {
    expect(await semAcesso.vai("/app/licao/s01-l1")).toBe("404");
    expect(await responder(semAcesso, "s01-l1", "s01-e1", "x")).toMatchObject({ ok: false });
    const anonimo = navegadorDe(amb.url, "anonimo");
    const r = await responder(anonimo, "s01-l1", "s01-e1", "x");
    expect(r).not.toHaveProperty("ok");
    expect(JSON.stringify(r)).not.toContain("acertou");
    expect(await banco.exerciseResponse.count()).toBe(0);
  });

  test("antes da resposta, o gabarito não vai ao navegador", async () => {
    for (const licao of semana1.licoes) {
      expect(await aluno.vai(`/app/licao/${licao.id}`), licao.id).toBe("200");
      const html = await pagina(aluno, licao.id);
      const rsc = await (await aluno.pedir(`/app/licao/${licao.id}`, { headers: { RSC: "1" } })).text();
      for (const tudo of [html, rsc]) {
        expect(tudo).not.toMatch(/linhaErrada|\\?"correta\\?"/);
        for (const x of semana1.exercicios) {
          expect(tudo, x.id).not.toContain(x.explicacao.slice(0, 30));
          expect(tudo, x.id).not.toContain(x.dica.slice(0, 30));
        }
      }
    }
    // Ordene: os itens nunca saem na ordem certa.
    const ordem = e("s01-e3") as { itens: string[] };
    const html = await pagina(aluno, "s01-l2");
    const posicoes = ordem.itens.map((item) => html.indexOf(`Subir: ${item}`));
    expect(posicoes.every((p) => p >= 0)).toBe(true);
    expect(posicoes).not.toEqual([...posicoes].sort((a, b) => a - b));
  });

  test("resposta errada dá a dica; a certa dá a explicação e fica guardada", async () => {
    const x = e("s01-e6") as { dica: string; explicacao: string; linhaErrada: number };
    expect(await responder(aluno, "s01-l3", "s01-e6", 4)).toEqual({ ok: true, acertou: false, dica: x.dica });
    expect(await pagina(aluno, "s01-l3")).not.toContain(x.explicacao.slice(0, 30));
    expect(await responder(aluno, "s01-l3", "s01-e6", x.linhaErrada)).toEqual({ ok: true, acertou: true, explicacao: x.explicacao });
    expect(await pagina(aluno, "s01-l3")).toContain(x.explicacao.slice(0, 30));
    expect(await banco.exerciseResponse.findMany({ orderBy: { tentativa: "asc" }, select: { correta: true, tentativa: true, resposta: true } })).toEqual([
      { correta: false, tentativa: 1, resposta: "4" },
      { correta: true, tentativa: 2, resposta: "6" },
    ]);
  });

  test("os outros tipos também são conferidos no servidor", async () => {
    const escolha = e("s01-e4") as { correta: string };
    expect(await responder(aluno, "s01-l3", "s01-e4", "cor")).toMatchObject({ acertou: false });
    expect(await responder(aluno, "s01-l3", "s01-e4", escolha.correta)).toMatchObject({ acertou: true });
    const itens = (e("s01-e3") as { itens: string[] }).itens;
    expect(await responder(aluno, "s01-l2", "s01-e3", [...itens].reverse())).toMatchObject({ acertou: false });
    expect(await responder(aluno, "s01-l2", "s01-e3", itens)).toMatchObject({ acertou: true });
    expect(await responder(aluno, "s01-l2", "s01-e2", (e("s01-e2") as { correta: string }).correta)).toMatchObject({ acertou: true });
  });

  test("resposta fora do formato ou de outra lição é recusada sem gravar", async () => {
    const antes = await banco.exerciseResponse.count();
    for (const [licao, id, r] of [["s01-l3", "s01-e6", 99], ["s01-l3", "s01-e6", "6"], ["s01-l3", "s01-e4", "inventada"], ["s01-l2", "s01-e3", ["a"]], ["s01-l1", "s01-e6", 6], ["s01-l3", "nada", 1]] as const) {
      expect(await responder(aluno, licao, id, r), `${id} ${r}`).toMatchObject({ ok: false });
    }
    expect(await banco.exerciseResponse.count()).toBe(antes);
  });

  test("editar os arquivos e semear de novo não perde progresso; o que sai é arquivado", async () => {
    const u = await banco.user.findUniqueOrThrow({ where: { email: "aluna@exemplo.test" }, include: { matriculas: true } });
    const matricula = u.matriculas[0]!;
    await banco.lessonProgress.upsert({
      where: { enrollmentId_lessonId: { enrollmentId: matricula.id, lessonId: "s01-l5" } },
      update: {},
      create: { enrollmentId: matricula.id, lessonId: "s01-l5", status: "CONCLUIDA" },
    });
    const progresso = () => banco.lessonProgress.findMany({ orderBy: { id: "asc" }, select: { id: true, lessonId: true, status: true } });
    const respostas = () => banco.exerciseResponse.findMany({ orderBy: { id: "asc" } });
    const [p, r] = [await progresso(), await respostas()];

    // Muda um texto, troca a ordem, tira a lição 5 (com os exercícios e a missão dela).
    const { pasta, editar } = copia();
    editar("s01-l1.json", (l) => (l.titulo = "Título novo"));
    editar("semana.json", (s) => (s.licoes = ["s01-l2", "s01-l1", "s01-l3", "s01-l4"]));
    editar("exercicios.json", (lista) => lista.splice(6));
    unlinkSync(path.join(pasta, "01", "s01-l5.json"));
    unlinkSync(path.join(pasta, "01", "missao-2.json"));
    // O plano da aula aponta para o que acabou de sair; sem ele, os slides saem na ordem do texto.
    unlinkSync(path.join(pasta, "01", "aula.json"));
    await gravarConteudo(banco, lerConteudo(pasta));

    expect(await progresso()).toEqual(p);
    expect(await respostas()).toEqual(r);
    expect(await banco.lesson.findUniqueOrThrow({ where: { id: "s01-l5" }, select: { arquivada: true } })).toEqual({ arquivada: true });
    expect(await banco.exercise.count({ where: { arquivado: true } })).toBe(2);
    expect(await banco.missao.count({ where: { arquivada: true } })).toBe(1);
    expect((await banco.lesson.findMany({ where: { arquivada: false }, orderBy: { ordem: "asc" } })).map((l) => l.id)).toEqual(["s01-l2", "s01-l1", "s01-l3", "s01-l4"]);
    expect(await aluno.vai("/app/licao/s01-l5")).toBe("404");
    expect(await pagina(aluno, "s01-l1")).toContain("Título novo");
    // Repetir o mesmo conteúdo editado também não grava nada.
    expect((await gravarConteudo(banco, lerConteudo(pasta))).mudancas).toBe(0);

    // Voltando os arquivos, a lição volta com o progresso.
    await gravarConteudo(banco, lido);
    expect(await aluno.vai("/app/licao/s01-l5")).toBe("200");
    expect(await progresso()).toEqual(p);
    expect(await banco.lesson.count({ where: { arquivada: true } })).toBe(0);
  });

  test("início e trilha mostram título e projeto da semana", async () => {
    for (const rota of ["/app", "/app/trilha"]) expect(await (await aluno.pedir(rota)).text(), rota).toContain(semana1.titulo);
    const trilha = await (await aluno.pedir("/app/trilha")).text();
    expect(trilha).toContain(lido[11]!.titulo);
    expect(trilha).toContain("ainda fechada");
  });
});
