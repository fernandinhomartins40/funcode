// Exercícios entre o Codey e o portal, com as peças de verdade neste computador: portal, ponte, banco descartável e o
// conteúdo de conteudo/semanas. A "internet" do Codey é um repasse local que o teste derruba e religa.
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { connect, createServer, type Server, type Socket } from "node:net";
import path from "node:path";
import { gravarConteudo, lerConteudo } from "@funcode/db/conteudo";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { acoesPublicadas, chamarAcao, navegadorDe } from "./ambiente";
import { poll, prepararCodey, temCodey } from "./codey-de-teste";

const semana = lerConteudo()[0]!;
const ex = (id: string) => semana.exercicios.find((x) => x.id === id)!;
const licaoDe = (id: string) => semana.licoes.find((l) => l.blocos.some((b) => b.tipo === "exercicio" && b.id === id))!.id;
/** A resposta certa e uma errada de cada exercício, tiradas do arquivo. */
const certa = (id: string) => {
  const e = ex(id);
  return e.tipo === "caca-ao-erro" ? e.linhaErrada : e.tipo === "ordene" ? e.itens : e.correta;
};
const errada = (id: string) => {
  const e = ex(id);
  return e.tipo === "caca-ao-erro" ? e.linhaErrada + 1 : e.tipo === "ordene" ? [...e.itens].reverse() : e.opcoes.find((o) => o !== e.correta)!;
};

function repasse() {
  const abertas = new Set<Socket>();
  let ligada = true;
  let servidor: Server;
  return {
    async abrir(alvo: string) {
      const { port } = new URL(alvo);
      servidor = createServer((de) => {
        if (!ligada) return void de.destroy();
        const para = connect(Number(port), "127.0.0.1");
        for (const s of [de, para]) abertas.add(s.on("error", () => s.destroy()).on("close", () => abertas.delete(s)));
        de.pipe(para).pipe(de);
      });
      await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", r));
      return `http://127.0.0.1:${(servidor.address() as { port: number }).port}`;
    },
    cortar() {
      ligada = false;
      for (const s of abertas) s.destroy();
    },
    voltar: () => void (ligada = true),
    fechar: () => (servidor.close(), abertas.forEach((s) => s.destroy())),
  };
}

describe.skipIf(!temCodey)("exercícios entre o Codey e o portal", () => {
  const internet = repasse();
  let p: Awaited<ReturnType<typeof prepararCodey>>;
  type Aluno = Awaited<ReturnType<typeof p.aluno>>;
  let ana: Aluno, beto: Aluno, carla: Aluno, semCurso: Aluno;

  beforeAll(async () => {
    p = await prepararCodey(undefined, internet.abrir);
    await gravarConteudo(p.banco, lerConteudo(), { publicar: true });
    ana = await p.aluno("Ana Teste", "ana@exemplo.test");
    beto = await p.aluno("Beto Teste", "beto@exemplo.test");
    carla = await p.aluno("Carla Teste", "carla@exemplo.test");
    semCurso = await p.aluno("Davi Teste", "davi@exemplo.test");
    for (const a of [ana, beto, carla]) await liberar(a.id);
  }, 120_000);
  afterAll(async () => {
    internet.fechar();
    await p?.limpar();
  });

  async function liberar(userId: string) {
    const curso = await p.banco.course.findUniqueOrThrow({ where: { slug: "fun-code" } });
    const plano = await p.banco.plan.upsert({ where: { slug: "t" }, update: {}, create: { nome: "T", slug: "t", precoCentavos: 0, cursos: { create: { courseId: curso.id } } } });
    await p.banco.subscription.create({ data: { userId, planId: plano.id, status: "ATIVA", precoCentavos: 0, periodicidade: "UNICA", semExpiracao: true } });
  }
  /** O que o site faz quando o aluno aperta "Conferir resposta". */
  async function noSite(a: Aluno, id: string, resposta: unknown) {
    const acao = acoesPublicadas().find((x) => x.nome === "responderExercicio")!.id;
    const r = await a.n.pedir(`/app/licao/${licaoDe(id)}`, { method: "POST", headers: { "Next-Action": acao, Accept: "text/x-component", "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify([licaoDe(id), id, resposta]) });
    const linha = (await r.text()).split("\n").find((l) => /^\d+:\{"ok":/.test(l))!;
    return JSON.parse(linha.slice(linha.indexOf("{")));
  }
  const noCodey = (id: string, resposta: unknown) => p.local("/exercicios/responder", { id, versao: ex(id).versao, resposta });
  /** Abrir a tela de Exercícios: manda o que espera e pergunta ao portal. Devolve o que aparece resolvido. */
  const tela = async () => {
    const r = await p.local("/exercicios/atualizar", {});
    return (r.semanas[0].exercicios as { id: string; resolvido: unknown }[]).filter((e) => e.resolvido).map((e) => e.id);
  };
  const acertos = (a: Aluno, id?: string) => p.banco.exerciseResponse.count({ where: { correta: true, ...(id && { exerciseId: id }), progress: { enrollment: { userId: a.id } } } });
  const fila = () => (JSON.parse(readFileSync(path.join(p.dados, "data", "respostas.json"), "utf8")) as { exercicio: { id: string } }[]).map((x) => x.exercicio.id);

  test("sem conta e sem internet o Codey funciona; ao conectar, o acerto vai para o portal", async () => {
    await p.abrirCodey();
    internet.cortar();
    expect(await noCodey("s01-e1", errada("s01-e1"))).toEqual({ acertou: false, dica: ex("s01-e1").dica });
    expect(await noCodey("s01-e1", certa("s01-e1"))).toEqual({ acertou: true, explicacao: ex("s01-e1").explicacao });
    expect(await tela()).toEqual(["s01-e1"]);
    internet.voltar();
    await p.parear(ana.n);
    await poll(() => acertos(ana, "s01-e1")).toBe(1);
    await poll(fila).toEqual([]);
    // A lição no site mostra resolvido, com a explicação.
    expect(await (await ana.n.pedir(`/app/licao/${licaoDe("s01-e1")}`)).text()).toContain(ex("s01-e1").explicacao.slice(0, 30));
    await noCodey("s01-e1", certa("s01-e1"));
    await tela();
    expect([await acertos(ana), fila()]).toEqual([1, []]);
  }, 60_000);

  test("o que foi resolvido no site aparece no Codey", async () => {
    expect(await noSite(ana, "s01-e2", errada("s01-e2"))).toMatchObject({ acertou: false });
    expect(await tela()).toEqual(["s01-e1"]);
    expect(await noSite(ana, "s01-e2", certa("s01-e2"))).toMatchObject({ acertou: true });
    expect(await tela()).toEqual(["s01-e1", "s01-e2"]);
  }, 60_000);

  test("internet que cai e volta, e o mesmo exercício nos dois lugares: nada se perde nem duplica", async () => {
    internet.cortar();
    for (const id of ["s01-e3", "s01-e4"]) expect(await noCodey(id, certa(id))).toMatchObject({ acertou: true });
    await tela();
    expect(fila()).toEqual(["s01-e3", "s01-e4"]);
    // Enquanto o Codey está sem rede, o mesmo aluno resolve um deles no celular.
    await noSite(ana, "s01-e3", certa("s01-e3"));
    internet.voltar();
    await poll(async () => (await tela(), fila())).toEqual([]);
    expect([await acertos(ana, "s01-e3"), await acertos(ana, "s01-e4")]).toEqual([1, 1]);
    // Ao mesmo tempo.
    await Promise.all([noSite(ana, "s01-e5", certa("s01-e5")), noCodey("s01-e5", certa("s01-e5")), noSite(ana, "s01-e5", certa("s01-e5"))]);
    await poll(async () => (await tela(), fila())).toEqual([]);
    expect(await acertos(ana, "s01-e5")).toBe(1);
  }, 90_000);

  test("duas contas no mesmo PC: cada uma vê e envia só o que é dela", async () => {
    internet.cortar();
    await noCodey("s01-e6", certa("s01-e6")); // da Ana, preso no PC
    await p.local("/portal/desconectar", {});
    internet.voltar();
    expect(await tela()).toEqual([]); // sem conta, nada da Ana
    await p.parear(beto.n, "PC da sala");
    expect(await tela()).toEqual([]);
    await noCodey("s01-e7", certa("s01-e7"));
    await poll(() => acertos(beto, "s01-e7")).toBe(1);
    expect([await acertos(beto), await acertos(ana, "s01-e6"), await acertos(ana, "s01-e7"), fila()]).toEqual([1, 0, 0, ["s01-e6"]]);
    await p.local("/portal/desconectar", {});
    await p.parear(ana.n);
    await poll(() => acertos(ana, "s01-e6")).toBe(1);
    await poll(fila).toEqual([]);
    expect((await tela()).sort()).toEqual(["s01-e1", "s01-e2", "s01-e3", "s01-e4", "s01-e5", "s01-e6"]);
    expect(await acertos(beto)).toBe(1);
  }, 90_000);

  test("sem acesso ao curso, o acerto espera no PC sem travar nada e vai quando o acesso chega", async () => {
    await p.local("/portal/desconectar", {});
    await p.parear(semCurso.n);
    expect(await noCodey("s01-e8", certa("s01-e8"))).toMatchObject({ acertou: true });
    await p.local("/portal/passo", { projetoId: "nave", missao: { id: "s01-m1", versao: 2, passo: 1 }, comGuia: true });
    await poll(() => p.banco.progressoMissao.count({ where: { userId: semCurso.id } })).toBe(1);
    expect(await tela()).toEqual(["s01-e8"]);
    expect([fila(), await acertos(semCurso)]).toEqual([["s01-e8"], 0]);
    await liberar(semCurso.id);
    await poll(async () => (await tela(), acertos(semCurso, "s01-e8"))).toBe(1);
    expect(fila()).toEqual([]);
    await p.local("/portal/desconectar", {});
  }, 60_000);

  test("resposta errada ou forjada não vira acerto, e o gabarito é o do servidor", async () => {
    const chave = `fcd_${randomBytes(32).toString("base64url")}`;
    await p.banco.dispositivo.create({ data: { userId: carla.id, nomePc: "PC falso", chaveHash: createHash("sha256").update(chave).digest("hex") } });
    const mandar = async (corpo: unknown, comChave: string | null = chave) => {
      const r = await navegadorDe(p.amb.url, "forjado").pedir("/api/codey/exercicios", { method: "POST", headers: { "Content-Type": "application/json", ...(comChave && { Authorization: `Bearer ${comChave}` }) }, body: JSON.stringify(corpo) });
      return [r.status, (await r.json()).resultado];
    };
    const msg = (id: string, resposta: unknown, versao = 1) => ({ versao: 1, tipo: "exercicio-feito", exercicio: { id, versao }, resposta });
    expect(await mandar(msg("s01-e1", certa("s01-e1")), null)).toEqual([401, undefined]);
    expect(await mandar(msg("s01-e1", certa("s01-e1")), `fcd_${"a".repeat(43)}`)).toEqual([401, undefined]);
    for (const torta of [{ ...msg("s01-e1", errada("s01-e1")), acertou: true }, { ...msg("s01-e1", "x"), userId: ana.id }, msg("s01-e1", { certo: true }), msg("../x", 1), {}]) expect(await mandar(torta)).toEqual([400, undefined]);
    for (const id of semana.exercicios.map((e) => e.id)) expect(await mandar(msg(id, errada(id))), id).toEqual([422, "resposta-errada"]);
    expect(await mandar(msg("s01-e1", "opção que não existe"))).toEqual([422, "resposta-errada"]);
    expect(await mandar(msg("s09-e1", 1))).toEqual([409, "desconhecido"]);
    expect(await mandar(msg("s01-e1", certa("s01-e1"), 2))).toEqual([409, "versao-nova"]);
    await p.banco.exercise.update({ where: { id: "s01-e8" }, data: { versao: 2 } });
    expect(await mandar(msg("s01-e8", certa("s01-e8"), 1))).toEqual([422, "versao-antiga"]);
    await p.banco.exercise.update({ where: { id: "s01-e8" }, data: { versao: 1 } });
    expect(await acertos(carla)).toBe(0);

    expect(await mandar(msg("s01-e1", certa("s01-e1")))).toEqual([200, "gravado"]);
    expect(await mandar(msg("s01-e1", certa("s01-e1")))).toEqual([200, "repetido"]);
    const juntas = await Promise.all(Array.from({ length: 5 }, () => mandar(msg("s01-e2", certa("s01-e2")))));
    expect(juntas.filter(([, r]) => r === "gravado")).toHaveLength(1);
    expect(await acertos(carla)).toBe(2);
    const lista = await (await navegadorDe(p.amb.url, "forjado").pedir("/api/codey/exercicios", { headers: { Authorization: `Bearer ${chave}` } })).json();
    expect(lista).toEqual({ resolvidos: [{ id: "s01-e1", versao: 1 }, { id: "s01-e2", versao: 1 }] });

    await p.banco.user.update({ where: { id: carla.id }, data: { situacao: "SUSPENSO" } });
    expect(await mandar(msg("s01-e3", certa("s01-e3")))).toEqual([403, undefined]);
    await p.banco.user.update({ where: { id: carla.id }, data: { situacao: "ATIVO" } });
  }, 60_000);

  test("todos os exercícios reais têm o mesmo resultado no site e no Codey", async () => {
    for (const e of semana.exercicios) {
      for (const r of [errada(e.id), certa(e.id)]) {
        const site = await noSite(beto, e.id, r);
        const codey = await noCodey(e.id, r);
        expect(codey.acertou, `${e.id}: ${JSON.stringify(r)}`).toBe(site.acertou);
        expect(codey.acertou ? codey.explicacao : codey.dica, e.id).toBe(site.acertou ? site.explicacao : site.dica);
      }
    }
  }, 60_000);
});
