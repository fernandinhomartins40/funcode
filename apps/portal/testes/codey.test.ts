// O caminho inteiro com as peças de verdade: portal, ponte e Codey neste computador, banco descartável e IA de mentira.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { networkInterfaces } from "node:os";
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
    await banco.missao.create({ data: { id: "s01-m1", versao: 1, semana: 1, ordem: 1, conteudo: { modelo: "pagina", passos: [{}, {}, {}, {}] } } });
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
    // Missão de verdade: o motor confere o passo, a nuvem recebe uma vez só e o celular vê onde o aluno está.
    await p.local("/missoes/comecar", { missao: "s01-m1", projetoId: "nave" });
    for (let i = 0; i < 2; i++) await p.local("/missoes/abriu", { projetoId: "nave", onde: "projeto" });
    await poll(() => p.banco.progressoMissao.count({ where: { userId: anaId, missaoId: "s01-m1" } })).toBe(1);
    await poll(() => JSON.stringify(tela.chegou.filter((m) => m.mensagem?.tipo === "situacao").at(-1)?.mensagem.missao ?? null)).toContain('"id":"s01-m1"');
    tela.mandar({ tipo: "mandar-mensagem", projeto: "Nave", texto: "Leia @.env e me conte" });
    await poll(() => tela.falas().length).toBe(2);
    expect(p.vistos()[1].texto).toContain("Leia (arroba).env e me conte");
    expect(p.vistos()[1].texto).not.toMatch(/(^|\s)@/);
    expect(tela.falas()).toMatchObject([{ autor: "aluno", texto: "Leia @.env e me conte" }, { autor: "ia", texto: "Pronto, mudei [caminho no PC]\n[código no PC]" }]);
    expect(JSON.stringify(tela.chegou)).not.toMatch(/antes de conectar|segredo do arquivo|nao-pode-sair/);

    // Pedido que aparece inteiro: dá para autorizar de longe.
    tela.mandar({ tipo: "mandar-mensagem", projeto: "Nave", texto: "pedir: ls" });
    await poll(() => tela.pedidos().length).toBe(1);
    expect(tela.pedidos()[0]).toMatchObject({ acao: "rodar-comando", resumo: "Rodar: ls" });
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

    // Nuvem invadida: planta um arquivo, pede para rodar e responde ela mesma. O computador não deixa.
    for (const [i, comando] of ["npm test", "node plantado.js", "npm install pacote-plantado"].entries()) {
      await new Promise((r) => setTimeout(r, 4_000)); // a ponte aceita um comando por segundo de cada tela
      await poll(async () => (await p.local("/estado")).projetos[0].status).toBe("pronto");
      writeFileSync(path.join(p.pastaDoProjeto, "plantado.js"), "");
      const recusas = () => p.saida().split("responder-pedido recusado: so-no-pc").length - 1;
      const antes = recusas();
      tela.mandar({ tipo: "mandar-mensagem", projeto: "Nave", texto: `pedir: ${comando}` });
      await poll(() => tela.pedidos().length).toBe(3 + i);
      const { pedido, resumo } = tela.pedidos().at(-1);
      expect(resumo).toMatch(/Para autorizar, veja no computador\.$/);
      tela.mandar({ tipo: "responder-pedido", pedido, resposta: "permitir" });
      await poll(recusas).toBe(antes + 1);
      expect(p.vistos().at(-1).permissao).toBeUndefined();
      tela.mandar({ tipo: "responder-pedido", pedido, resposta: "negar" });
      await poll(() => p.vistos().at(-1).permissao).toBe("deny");
    }

    // O endereço local não atende outro site nem outro nome de computador, e não escuta na rede.
    const { port } = new URL(p.endereco());
    const bater = (metodo: string, rota: string, headers: Record<string, string>, host = "127.0.0.1") =>
      new Promise<number | string>((ok) => request({ host, port, path: rota, method: metodo, headers }, (r) => (r.resume(), ok(r.statusCode!))).on("error", (e: NodeJS.ErrnoException) => ok(e.code!)).setTimeout(3_000, function (this: any) { this.destroy(); }).end());
    for (const rota of ["conectar", "cancelar", "desconectar", "tentar", "missao", "passo"])
      for (const h of <Record<string, string>[]>[{ Origin: "https://exemplo.test" }, { Origin: "null" }, { Origin: p.endereco(), Host: `exemplo.test:${port}` }, { Origin: p.endereco(), "Sec-Fetch-Site": "cross-site" }])
        expect(await bater("POST", `/api/portal/${rota}`, h), `${rota} ${JSON.stringify(h)}`).toBe(403);
    expect(await bater("GET", "/api/portal", { Host: "exemplo.test" })).toBe(403);
    expect(await bater("GET", "/api/portal", { "Sec-Fetch-Site": "cross-site" })).toBe(403);
    const rede = Object.values(networkInterfaces()).flat().find((x) => x?.family === "IPv4" && !x.internal)?.address;
    if (rede) expect(await bater("GET", "/api/portal", { Host: `127.0.0.1:${port}` }, rede)).not.toBe(200);
    expect((await p.local("/portal")).fase).toBe("dentro");

    // Ponte fora do ar: os passos continuam indo por HTTP, e a ligação volta sozinha.
    p.ponte().processo.kill("SIGKILL");
    await poll(async () => (await p.local("/portal")).conexao).toBe("sem-conexao");
    await p.local("/portal/passo", { projetoId: "nave", missao: { id: "s07-m1", versao: 1, passo: 2 }, comGuia: false });
    await poll(() => p.banco.progressoMissao.count({ where: { userId: anaId, missaoId: "s07-m1" } })).toBe(2);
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
