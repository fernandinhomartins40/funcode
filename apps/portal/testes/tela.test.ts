// A tela de acompanhar sem navegador: a ligação com a ponte e o que ela mostra a cada mensagem.
import type { MensagemParaTela } from "@funcode/contratos";
import { describe, expect, test } from "vitest";
import { criarConexaoDaTela, espera, type Deps, type Elo, type Socket } from "../src/components/acompanhar/conexao";
import { computadorInicial, INICIAL, lerResumo, reduzir, type Acao, type Estado } from "../src/components/acompanhar/estado";

const PC = "aparelho-0001";
const turno = () => new Promise((r) => setTimeout(r, 0));

function montar() {
  const elos: Elo[] = [];
  const recebidas: MensagemParaTela[] = [];
  const sockets: (Socket & { protocolos: string[]; enviados: string[] })[] = [];
  const agenda: { f: () => void; ms: number; vivo: boolean }[] = [];
  const mundo = { online: true, bilhete: { status: 200 } as { status: number } | "sem-rede", pedidos: 0, agora: 1 };
  const deps: Deps = {
    pedirBilhete: async () => {
      mundo.pedidos++;
      if (mundo.bilhete === "sem-rede") throw new Error("rede");
      return { status: mundo.bilhete.status, corpo: { url: "wss://p/tela", protocolos: ["funcode.v1", `bilhete.${mundo.pedidos}`] } };
    },
    abrir: (_url, protocolos) => {
      const s = { readyState: 0, protocolos, enviados: [] as string[], send: (t: string) => void s.enviados.push(t), close: () => void (s.readyState = 3), onopen: null as any, onclose: null as any, onmessage: null as any, onerror: null };
      sockets.push(s);
      return s;
    },
    online: () => mundo.online,
    aoMudar: (e) => elos.push(e),
    aoReceber: (m) => recebidas.push(m),
    sortear: () => 1,
    agora: () => mundo.agora,
    agendar: (f, ms) => {
      const t = { f, ms, vivo: true };
      agenda.push(t);
      return t;
    },
    cancelar: (t) => t && ((t as { vivo: boolean }).vivo = false),
  };
  const c = criarConexaoDaTela(deps);
  const s = () => sockets.at(-1)!;
  const abrir = async () => {
    await turno();
    s().readyState = 1;
    (s().onopen as () => void)();
  };
  const proxima = () => agenda.filter((t) => t.vivo).at(-1);
  const passar = async () => {
    const t = proxima()!;
    t.vivo = false;
    t.f();
    await turno();
  };
  const cair = (code: number) => s().onclose!({ code });
  return { c, mundo, elos, recebidas, sockets, s, abrir, proxima, passar, cair };
}

describe("ligação da tela", () => {
  test("espera dobra até 60 s e é sorteada entre metade e o total", () => {
    expect([0, 1, 2, 5, 6, 20].map((n) => espera(n, 1))).toEqual([1000, 2000, 4000, 32000, 60000, 60000]);
    expect(espera(3, 0)).toBe(4000);
  });

  test("um bilhete por conexão; queda reconecta esperando mais a cada falha; um minuto de pé zera", async () => {
    const m = montar();
    m.c.ligar();
    await m.abrir();
    expect(m.c.elo()).toBe("ligada");
    m.cair(1012);
    expect([m.c.elo(), m.proxima()!.ms]).toEqual(["reconectando", 1000]);
    await m.passar();
    m.cair(1006);
    expect(m.proxima()!.ms).toBe(2000);
    await m.passar();
    await m.abrir();
    m.mundo.agora += 61_000;
    m.cair(4413);
    expect(m.proxima()!.ms).toBe(1000);
    await m.passar();
    expect(m.sockets.map((x) => x.protocolos[1])).toEqual(["bilhete.1", "bilhete.2", "bilhete.3", "bilhete.4"]);
  });

  test("cada código de fechamento e cada resposta do bilhete têm destino", async () => {
    const suspensa = montar();
    suspensa.c.ligar();
    await suspensa.abrir();
    suspensa.cair(4403);
    expect(suspensa.c.elo()).toBe("suspensa");
    suspensa.c.retomar();
    await turno();
    expect(suspensa.mundo.pedidos).toBe(1);

    // Sessão encerrada: a ponte fecha com 4401 e o bilhete novo confirma.
    const sessao = montar();
    sessao.c.ligar();
    await sessao.abrir();
    sessao.mundo.bilhete = { status: 401 };
    sessao.cair(4401);
    await sessao.passar();
    expect(sessao.c.elo()).toBe("sessao");

    const ociosa = montar();
    ociosa.c.ligar();
    await ociosa.abrir();
    ociosa.cair(4408);
    expect(ociosa.c.elo()).toBe("pausada");
    expect(ociosa.proxima()).toBeUndefined();
    ociosa.c.retomar();
    await ociosa.abrir();
    expect(ociosa.c.elo()).toBe("ligada");

    const excesso = montar();
    excesso.c.ligar();
    await excesso.abrir();
    excesso.cair(4429);
    expect(excesso.proxima()!.ms).toBe(60_000);

    for (const [status, elo] of [[403, "suspensa"], [429, "reconectando"], [503, "indisponivel"], [500, "reconectando"]] as const) {
      const m = montar();
      m.mundo.bilhete = { status };
      m.c.ligar();
      await turno();
      expect([status, m.c.elo()]).toEqual([status, elo]);
      expect(m.sockets).toHaveLength(0);
    }
  });

  test("aba escondida solta a ligação e não volta sozinha; sem internet espera a rede", async () => {
    const m = montar();
    m.c.ligar();
    await m.abrir();
    const velho = m.s();
    m.c.pausar();
    expect([m.c.elo(), velho.readyState, m.proxima()]).toEqual(["pausada", 3, undefined]);
    m.c.retomar();
    await m.abrir();
    expect(m.c.elo()).toBe("ligada");
    m.mundo.online = false;
    m.c.caiuARede();
    expect(m.c.elo()).toBe("sem-internet");
    expect(m.c.enviar({ versao: 1, tipo: "comando", envio: 1, aparelho: PC, mensagem: { versao: 1, tipo: "parar", projeto: "Nave" } })).toBe(false);
    m.mundo.online = true;
    m.c.retomar();
    await m.abrir();
    expect(m.c.elo()).toBe("ligada");
  });

  test("só o que está no contrato chega à tela", async () => {
    const m = montar();
    m.c.ligar();
    await m.abrir();
    for (const data of ["x", "{}", '{"versao":1,"tipo":"html","html":"<img>"}', '{"versao":1,"tipo":"aparelhos","aparelhos":[],"extra":1}', new Uint8Array([1])]) m.s().onmessage!({ data });
    expect(m.recebidas).toEqual([]);
    m.s().onmessage!({ data: '{"versao":1,"tipo":"aparelhos","aparelhos":[]}' });
    expect(m.recebidas).toHaveLength(1);
  });
});

// ---------- O que a tela mostra ----------

const v = 1 as const;
const situacao = (ia: "pronta" | "trabalhando" | "esperando-permissao", projeto = "Nave") => ({ versao: v, tipo: "situacao" as const, projeto, missao: null, ia });
const pedido = (n: number) => ({ versao: v, tipo: "pedido" as const, pedido: `00000000-0000-4000-8000-00000000000${n}`, acao: "rodar-comando" as const, resumo: "Rodar: npm test" });
const pc = (mais: object = {}) => ({ id: PC, nome: "PC da Ana", ligado: true, ultimoContato: null, situacao: situacao("esperando-permissao"), pedido: pedido(1), ...mais });
const chegou = (mensagem: MensagemParaTela): Acao => ({ tipo: "chegou", mensagem });
const lista = (mais: object = {}) => chegou({ versao: v, tipo: "aparelhos", aparelhos: [pc(mais)] });
const doPc = (mensagem: any) => chegou({ versao: v, tipo: "do-aparelho", aparelho: PC, mensagem });
const depois = (...acoes: Acao[]) => acoes.reduce(reduzir, INICIAL);
const responder: Acao = { tipo: "responder", envio: 1, aparelho: PC, pedido: pedido(1).pedido, resposta: "permitir" };
const atual = (e: Estado) => e.computadores![0]!;

describe("o que a tela mostra", () => {
  test("'enviado' não é 'feito': só a situação que muda confirma", () => {
    const e = depois(lista(), responder, chegou({ versao: v, tipo: "enviado", envio: 1 }));
    expect(e.ops.resposta?.fase).toBe("no-pc");
    expect(e.nota).toBeUndefined();
    expect(reduzir(e, doPc(situacao("esperando-permissao"))).ops.resposta).toBeDefined();
    const fim = reduzir(e, doPc(situacao("trabalhando")));
    expect([fim.ops.resposta, atual(fim).pedido, fim.nota?.tom]).toEqual([undefined, null, "ok"]);
    expect(reduzir(e, { tipo: "demorou", qual: "resposta", envio: 1 }).ops.resposta?.fase).toBe("sem-resposta");
    expect(reduzir(e, { tipo: "demorou", qual: "resposta", envio: 99 }).ops.resposta?.fase).toBe("no-pc");
  });

  test("pedido trocado: o anterior sai, o novo não nasce respondido", () => {
    const e = depois(lista(), responder, doPc(pedido(2)));
    expect([atual(e).pedido?.pedido, e.ops.resposta]).toEqual([pedido(2).pedido, undefined]);
  });

  test("o mesmo pedido com outro texto: a resposta antiga cai e a tela manda ler de novo; repetido igual não muda nada", () => {
    const e = depois(lista(), responder, doPc({ ...pedido(1), resumo: "Rodar: npm test (vite build)" }));
    expect([atual(e).pedido?.resumo, e.ops.resposta, e.nota?.tom]).toEqual(["Rodar: npm test (vite build)", undefined, "atencao"]);
    const igual = depois(lista(), responder, doPc(pedido(1)));
    expect([igual.ops.resposta?.fase, igual.nota]).toEqual(["saindo", undefined]);
  });

  test("computador desligado no meio não vira confirmação", () => {
    const e = depois(lista(), responder, lista({ ligado: false, pedido: null }));
    expect([e.ops.resposta, e.nota?.tom]).toEqual([undefined, "atencao"]);
    expect(atual(e).ligado).toBe(false);
  });

  test("recusado devolve o texto e diz o motivo; sem número vale para o que não saiu", () => {
    const mandar: Acao = { tipo: "mandar", envio: 2, aparelho: PC, texto: "faça uma nave" };
    const e = depois(lista(), mandar, chegou({ versao: v, tipo: "recusado", envio: 2, motivo: "aparelho-desligado" }));
    expect([e.ops.mensagem, e.devolvida?.texto]).toEqual([undefined, "faça uma nave"]);
    expect(e.nota?.texto).toContain("desligado");
    const rapido = depois(lista(), mandar, chegou({ versao: v, tipo: "recusado", envio: null, motivo: "devagar" }));
    expect(rapido.nota?.texto).toContain("seguidos");
  });

  test("a mensagem se confirma quando volta pela conversa; trocar de projeto limpa a conversa; queda marca a falha", () => {
    let e = depois(lista({ pedido: null, situacao: situacao("pronta") }), { tipo: "mandar", envio: 1, aparelho: PC, texto: "oi" });
    e = reduzir(e, doPc({ versao: v, tipo: "fala", autor: "aluno", texto: "oi" }));
    expect([e.ops.mensagem, atual(e).falas.length]).toEqual([undefined, 1]);
    e = reduzir(reduzir(e, { tipo: "caiu" }), { tipo: "caiu" });
    expect(atual(e).falas.map((f) => f.autor)).toEqual(["aluno", "lacuna"]);
    e = reduzir(e, doPc(situacao("pronta", "Outro")));
    expect(atual(e).falas).toEqual([]);
  });

  test("escolhe o computador com pedido; o resumo do Codey esconde o autorizar", () => {
    const dois = depois(chegou({ versao: v, tipo: "aparelhos", aparelhos: [pc({ id: "aparelho-0002", pedido: null }), pc()] })).computadores!;
    expect(computadorInicial(dois)).toBe(PC);
    expect(computadorInicial(dois, "aparelho-0002")).toBe("aparelho-0002");
    expect(lerResumo("Rodar um comando. Para autorizar, veja no computador.")).toEqual({ soNoPc: true, texto: "Rodar um comando." });
    expect(lerResumo("Rodar: npm test").soNoPc).toBe(false);
  });
});
