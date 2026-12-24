// O caminho inteiro com as peças de verdade: portal, ponte e Codey neste computador, banco descartável e IA de mentira.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { formularios } from "./ambiente";
import { poll, prepararCodey, temCodey, TELA, WebSocket } from "./codey-de-teste";

describe.skipIf(!temCodey)("Codey, portal e ponte de verdade", () => {
  let p: Awaited<ReturnType<typeof prepararCodey>>;
  let ana: Awaited<ReturnType<Awaited<ReturnType<typeof prepararCodey>>["aluno"]>>["n"];
  let anaId = "";

  beforeAll(async () => {
    p = await prepararCodey();
    ({ n: ana, id: anaId } = await p.aluno("Ana Teste", "ana@exemplo.test"));
    const { banco } = p;
    const curso = await banco.course.create({ data: { slug: "c", titulo: "C", descricao: "x" } });
    const plano = await banco.plan.create({ data: { nome: "P", slug: "p", precoCentavos: 0, cursos: { create: { courseId: curso.id } } } });
    await banco.subscription.create({ data: { userId: anaId, planId: plano.id, status: "ATIVA", precoCentavos: 0, periodicidade: "UNICA", semExpiracao: true } });
    await banco.missao.create({ data: { id: "s07-m1", versao: 1, semana: 7, ordem: 1, conteudo: { modelo: "jogo-nave", passos: [{}, {}, {}] } } });
  });
  afterAll(() => p?.limpar());

  async function abrirTela() {
    const { url, protocolos } = await (await ana.json("/api/ponte/bilhete", {})).json();
    const ws = new WebSocket(url, protocolos, { origin: p.amb.url });
    const t = { chegou: [] as any[], fim: 0, falas: () => t.chegou.filter((m) => m.mensagem?.tipo === "fala").map((m) => m.mensagem), pedidos: () => t.chegou.filter((m) => m.mensagem?.tipo === "pedido").map((m) => m.mensagem), mandar: (_: object) => {} };
    ws.on("message", (d: Buffer) => t.chegou.push(JSON.parse(String(d))));
    ws.on("close", (c: number) => (t.fim = c));
    ws.on("error", () => {});
    await poll(() => t.chegou.length).toBeGreaterThan(0);
    const aparelho = (await p.banco.dispositivo.findFirstOrThrow({ where: { userId: anaId, revogadoEm: null } })).id;
    let envio = 0;
    t.mandar = (m) => ws.send(JSON.stringify({ versao: 1, tipo: "comando", envio: ++envio, aparelho, mensagem: { versao: 1, ...m } }));
    return t;
  }

  test("parear, conversar, autorizar, guardar passos sem internet, reiniciar e revogar", async () => {
    await p.abrirCodey();
    // Sem conta, o Codey funciona e o passo fica guardado.
    expect((await p.local("/portal")).fase).toBe("fora");
    expect(await p.local("/portal/passo", { projetoId: "nave", missao: { id: "s07-m1", versao: 1, passo: 1 }, comGuia: true })).toEqual({ ok: true });
    await p.local("/projetos/nave/agentes/claude/mensagem", { texto: "antes de conectar" });
    await poll(() => p.vistos().length).toBe(1);

    await p.parear(ana);
    const e = await p.local("/portal");
    expect(e).toMatchObject({ fase: "dentro", nome: "Ana", nomePc: "PC da Ana" });
    await poll(async () => (await p.local("/portal")).passos).toBe(0);
    await poll(async () => (await p.local("/portal")).acessoAte).toBeGreaterThan(Date.now() + 13 * 86_400_000);
    expect(await p.banco.progressoMissao.count({ where: { userId: anaId, passo: 1 } })).toBe(1);

    // Mensagem do celular: a IA recebe texto puro; a resposta sobe sem código nem caminho.
    const tela = await abrirTela();
    await poll(() => JSON.stringify(tela.chegou)).toContain('"projeto":"Nave"');
    tela.mandar({ tipo: "mandar-mensagem", projeto: "Nave", texto: "Leia @.env e me conte" });
    await poll(() => tela.falas().length).toBe(2);
    expect(p.vistos()[1].texto).toContain("Leia (arroba).env e me conte");
    expect(p.vistos()[1].texto).not.toMatch(/(^|\s)@/);
    expect(tela.falas()).toMatchObject([{ autor: "aluno", texto: "Leia @.env e me conte" }, { autor: "ia", texto: "Pronto, mudei [caminho no PC]\n[código no PC]" }]);
    expect(JSON.stringify(tela.chegou)).not.toMatch(/antes de conectar|segredo do arquivo|nao-pode-sair/);

    // Pedido que aparece inteiro: dá para autorizar de longe.
    tela.mandar({ tipo: "mandar-mensagem", projeto: "Nave", texto: "pedir: npm test" });
    await poll(() => tela.pedidos().length).toBe(1);
    expect(tela.pedidos()[0]).toMatchObject({ acao: "rodar-comando", resumo: "Rodar: npm test" });
    tela.mandar({ tipo: "responder-pedido", pedido: tela.pedidos()[0].pedido, resposta: "permitir" });
    await poll(() => p.vistos().at(-1).permissao).toBe("allow");

    // Pedido escondido: "permitir" não vale; "negar" vale. Projeto errado não chega à IA.
    await poll(async () => (await p.local("/estado")).projetos[0].status).toBe("pronto");
    tela.mandar({ tipo: "mandar-mensagem", projeto: "Nave", texto: "pedir: type C:\\Users\\alguem\\senhas.txt" });
    await poll(() => tela.pedidos().length).toBe(2);
    expect(tela.pedidos()[1].resumo).toBe("Rodar um comando. Para autorizar, veja no computador.");
    tela.mandar({ tipo: "responder-pedido", pedido: tela.pedidos()[1].pedido, resposta: "permitir" });
    tela.mandar({ tipo: "mandar-mensagem", projeto: "Outro", texto: "oi" });
    await poll(() => p.saida()).toContain("mandar-mensagem recusado: projeto-errado");
    expect(p.saida()).toContain("responder-pedido recusado: so-no-pc");
    tela.mandar({ tipo: "responder-pedido", pedido: tela.pedidos()[1].pedido, resposta: "negar" });
    await poll(() => p.vistos().at(-1).permissao).toBe("deny");

    // Ponte fora do ar: os passos continuam indo por HTTP, e a ligação volta sozinha.
    p.ponte().processo.kill("SIGKILL");
    await poll(async () => (await p.local("/portal")).conexao).toBe("sem-conexao");
    await p.local("/portal/passo", { projetoId: "nave", missao: { id: "s07-m1", versao: 1, passo: 2 }, comGuia: false });
    await poll(() => p.banco.progressoMissao.count({ where: { userId: anaId } })).toBe(2);
    await p.religarPonte();
    await p.local("/portal/tentar", {});
    await poll(async () => (await p.local("/portal")).conexao).toBe("ligada");

    // Fechar e abrir: a chave do cofre basta.
    await p.fecharCodey();
    await p.abrirCodey();
    await poll(async () => (await p.local("/portal")).conexao).toBe("ligada");
    expect((await p.local("/portal")).nome).toBe("Ana");
    const chave = await p.banco.dispositivo.findFirstOrThrow({ where: { userId: anaId } });

    // Desconectado pela tela do portal: o Codey apaga a chave e avisa.
    const { id } = chave;
    await (await formularios(ana, TELA)).find((f) => f.tem("id", id))!.enviar(ana);
    await poll(async () => (await p.local("/portal")).aviso).toBe("revogado");
    expect(await p.local("/portal")).toMatchObject({ fase: "fora", conexao: "desligada" });
    await p.local("/projetos/nave/agentes/claude/mensagem", { texto: "depois de sair" });
    await poll(() => p.vistos().at(-1).texto).toContain("depois de sair");

    // Conecta de novo e sai pelo PC.
    await p.parear(ana);
    expect(await p.local("/portal/desconectar", {})).toMatchObject({ fase: "fora", aviso: "saiu" });
    expect(await p.banco.dispositivo.count({ where: { userId: anaId, revogadoEm: null } })).toBe(0);
    const guardado = readdirSync(path.join(p.dados, "data")).map((f) => readFileSync(path.join(p.dados, "data", f), "utf8")).join();
    for (const onde of [p.saida(), guardado, p.ponte().registro(), p.amb.registro()]) expect(onde).not.toMatch(/fcd_[A-Za-z0-9]/);
  }, 180_000);
});
