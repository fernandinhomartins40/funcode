// A missão da aula de ponta a ponta: professor, portal, ponte e dois Codeys de verdade, com IA de mentira. A "internet" de
// um deles é um repasse local que o teste corta e religa. O caminho é o mesmo das telas: rotas locais do app.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { lerConteudo } from "@funcode/db/conteudo";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { turmaEm, type Navegador } from "./aula-apoio";
import { prepararCodey, repasse, temCodey } from "./codey-de-teste";

/** Mais espaçado que o do apoio: a tela do professor tem limite de perguntas por minuto. */
const poll = (f: () => unknown, ms = 20_000) => expect.poll(f, { timeout: ms, interval: 500 });
const slides = lerConteudo()[0]!.roteiro;
const daMissao = slides.findIndex((s) => s.missao) + 1;
const missaoId = slides[daMissao - 1]!.missao!;

describe.skipIf(!temCodey)("missão da aula em dois Codeys", () => {
  const internet = repasse();
  let p: Awaited<ReturnType<typeof prepararCodey>>;
  let beto: Awaited<ReturnType<typeof p.outroCodey>>;
  let t: Awaited<ReturnType<typeof turmaEm>>;
  let prof: Navegador;
  let mandar: (corpo: object) => Promise<any>;
  let sessao = "";

  type Codey = Pick<typeof p, "local" | "dados">;
  const aula = async (c: Codey) => (await c.local("/portal")).aula;
  const missoes = async (c: Codey) => (await c.local("/missoes")).estado.andamentos as { projetoId: string; feitos: number[]; terminou: boolean }[];
  const linhas = async () => (await (await prof.pedir(`/api/aula/${t.encontro}/professor`)).json()).missao.alunos as any[];
  const linha = async (n: number) => (await linhas()).find((a) => a.nome === `Aluno Numero ${n}`);
  const projetos = async (c: Codey) => ((await c.local("/estado")).projetos as { id: string }[]).map((x) => x.id);

  beforeAll(async () => {
    p = await prepararCodey(undefined, internet.abrir);
    beto = await p.outroCodey();
    t = await turmaEm(p.amb, p.banco, 3);
    prof = await t.entrar("prof@exemplo.test");
    mandar = t.comandoDe(prof);
  }, 180_000);
  afterAll(async () => {
    internet.fechar();
    await p?.limpar();
  });

  test("a missão chega como convite, e nada é criado, aberto nem executado sem o clique", async () => {
    await p.abrirCodey();
    await p.parear(await t.entrar("aluno1@exemplo.test"), "PC da sala 1");
    sessao = (await mandar({ acao: "comecar", semana: 1 })).sessao;
    await mandar({ acao: "ir", sessao, de: 1, para: daMissao });
    await mandar({ acao: "abrir-missao", sessao, passo: daMissao });
    await poll(async () => (await aula(p))?.convite?.missao.titulo, 45_000).toBe(slides[daMissao - 1]!.titulo);
    await poll(async () => (await linha(1)).situacao).toBe("convite");
    expect((await linha(2)).situacao).toBe("sem-codey");
    expect([await missoes(p), await projetos(p), p.vistos()]).toEqual([[], ["nave"], []]);
  }, 90_000);

  test("sem internet, Começar diz a verdade e não abre; com ela de volta, começa e o professor vê o passo", async () => {
    const { convite } = await aula(p);
    internet.cortar();
    expect((await p.local("/portal/convite", { convite: convite.id, resposta: "comecar" })).erro).toContain("Sem internet");
    expect((await aula(p)).convite.id).toBe(convite.id);
    internet.voltar();
    expect(await p.local("/portal/convite", { convite: convite.id, resposta: "comecar" })).toEqual({ ok: true });
    expect((await aula(p)).convite).toBeUndefined();
    expect((await linha(1)).situacao).toBe("fazendo");
    expect(await missoes(p), "o sim do portal não abre nada: quem abre é a tela, com o aluno").toEqual([]);

    await p.local("/missoes/comecar", { missao: missaoId, projetoId: "nave" });
    await p.local("/missoes/abriu", { projetoId: "nave", onde: "projeto" });
    await poll(async () => (await linha(1)).passo).toBe(2);
  }, 60_000);

  test("quem conecta atrasado recebe, pode recusar, e a recusa não mexe em nada no computador", async () => {
    await beto.abrirCodey();
    await beto.parear(await t.entrar("aluno2@exemplo.test"), "PC da sala 2");
    await poll(async () => !!(await aula(beto))?.convite, 45_000).toBe(true);
    await beto.local("/portal/convite", { convite: (await aula(beto)).convite.id, resposta: "agora-nao" });
    expect((await aula(beto)).convite).toBeUndefined();
    await poll(async () => (await linha(2)).situacao).toBe("recusou");
    expect([await missoes(beto), await projetos(beto), beto.vistos()]).toEqual([[], ["nave"], []]);
  }, 90_000);

  test("ajuda: chega só o passo, sem internet a tela diz, e o atendido volta para o aluno", async () => {
    expect(await p.local("/portal/ajuda", { pedir: true, passo: 2 })).toEqual({ ok: true });
    expect(await p.local("/portal/ajuda", { pedir: true, passo: 2 })).toEqual({ ok: true });
    const { ajuda } = await linha(1);
    expect(ajuda).toEqual({ id: expect.any(String), passo: 2, ha: 0 });
    expect(await p.banco.pedidoAjuda.count()).toBe(1);
    expect((await aula(p)).missao).toEqual({ id: missaoId, ajuda: { passo: 2, situacao: "aberta" } });

    internet.cortar();
    await poll(async () => (await aula(p)).semInternet, 30_000).toBe(true);
    await mandar({ acao: "atender", sessao, pedido: ajuda.id });
    expect((await aula(p)).missao.ajuda.situacao, "ainda não dá para saber").toBe("aberta");
    expect((await p.local("/portal/ajuda", { pedir: false })).erro).toContain("Sem internet");
    internet.voltar();
    await poll(async () => (await aula(p)).missao.ajuda.situacao, 30_000).toBe("atendida");
    expect((await aula(p)).semInternet).toBeUndefined();

    expect(await p.local("/portal/ajuda", { pedir: true, passo: 2 })).toEqual({ ok: true });
    expect((await linha(1)).ajuda.passo).toBe(2);
    expect(await p.local("/portal/ajuda", { pedir: false })).toEqual({ ok: true });
    expect((await linha(1)).ajuda).toBeNull();
  }, 90_000);

  test("passos feitos sem internet chegam depois, e o professor vê quem terminou", async () => {
    internet.cortar();
    writeFileSync(path.join(p.pastaDoProjeto, "index.html"), "<h1>Oi</h1>");
    for (const passo of [3, 4]) await p.local("/missoes/marcou", { projetoId: "nave", missao: missaoId, passo });
    await poll(async () => (await missoes(p))[0]?.terminou, 45_000).toBe(true);
    expect((await linha(1)).passo, "nada chegou ainda").toBe(2);
    internet.voltar();
    await poll(async () => (await linha(1)).situacao, 30_000).toBe("terminou");
  }, 120_000);

  test("a aula acaba com o convite na tela: Começar é recusado, o convite sai e nada abre", async () => {
    // O mesmo computador passa para outra aluna: nada do Beto fica.
    await beto.local("/portal/desconectar", {});
    expect(await aula(beto)).toBeUndefined();
    await beto.parear(await t.entrar("aluno3@exemplo.test"), "PC da sala 2");
    await poll(async () => !!(await aula(beto))?.convite, 45_000).toBe(true);
    const { convite } = await aula(beto);
    await mandar({ acao: "encerrar", sessao });
    expect((await beto.local("/portal/convite", { convite: convite.id, resposta: "comecar" })).erro).toBe("O professor já fechou esta missão. Nada foi aberto.");
    expect(await aula(beto)).toBeUndefined();
    expect([await missoes(beto), await projetos(beto), beto.vistos()]).toEqual([[], ["nave"], []]);
    await poll(async () => await aula(p), 45_000).toBeUndefined();
  }, 120_000);

  test("nada do computador vai para o professor, e o registro do Codey não tem chave", async () => {
    await mandar({ acao: "comecar", semana: 1 });
    const tudo = JSON.stringify(await (await prof.pedir(`/api/aula/${t.encontro}/professor`)).json()) + (await (await prof.pedir(`/professor/aula/${t.encontro}`, { headers: { RSC: "1" } })).text());
    for (const s of ["PC da sala", "Nave", p.pastaDoProjeto, path.basename(p.dados)]) expect(tudo).not.toContain(s);
    for (const c of [p, beto]) {
      const disco = ["portal.json", "passos.json"].map((f) => path.join(c.dados, "data", f)).filter((f) => existsSync(f)).map((f) => readFileSync(f, "utf8"));
      expect(c.saida() + disco.join()).not.toMatch(/fcd_[A-Za-z0-9_-]{10}/);
    }
  });
});
