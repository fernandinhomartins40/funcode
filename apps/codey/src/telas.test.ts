// O que as telas mostram, montadas pelo mesmo Vite do painel e sem navegador.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer, type ViteDevServer } from "vite";

let vite: ViteDevServer;
before(async () => {
  const guardado = { getItem: () => null, setItem() {}, removeItem() {} };
  Object.assign(globalThis, { localStorage: guardado, sessionStorage: guardado });
  vite = await createServer({ configFile: fileURLToPath(new URL("../web/vite.config.ts", import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
});
after(() => vite.close());

const nada = () => {};
const pedido = { id: "p1", ferramenta: "Bash", resumo: "echo ok\nrm -rf segredo-no-fim", podeSempre: true };
const agente = { provedor: "claude", perfil: "a", status: "aguardando_permissao", atividade: "", ultimoResumo: "", atualizadoEm: 0, permissoes: [pedido], log: [], filaPendente: 0, cobranca: "assinatura", temChave: false, pasta: "C:\\loja", isolado: false };
const projeto = { id: "loja", nome: "Loja", pasta: "C:\\loja", prioridade: 1, status: "aguardando_permissao", atividade: "", permissoes: [pedido], agentes: [agente] };
const assistente = { fase: "parado", falas: [], estado: { preferencias: {} } };

/** O conteúdo de verdade, montado como a tela monta, com o progresso que o teste quiser. */
async function missoes(andamentos: object[] = [], guia = true) {
  const { montarMissoes } = await vite.ssrLoadModule("/src/lib/ensino.ts");
  const { carregarCatalogo } = await import("./ensino/conteudo.js");
  const semanas = carregarCatalogo().semanas.map((s) => ({ ...s, missoes: s.missoes.map((m) => ({ ...m, disponivel: true })) }));
  return { ...montarMissoes(semanas, { guia, andamentos }), guia, carregou: true, marcar: async () => true, mudarGuia: nada, comecar: async () => undefined };
}
const andamento = (x: object = {}) => ({ projetoId: "loja", missao: "s01-m1", versao: 1, feitos: [0], atual: 1, terminou: false, aberta: true, mexeu: "2026-01-01T00:00:00.000Z", ...x });
async function telaDoProjeto(dados: object) {
  const { ProjetoAberto } = await vite.ssrLoadModule("/src/components/ProjetoAberto.tsx");
  return renderToStaticMarkup(createElement(ProjetoAberto, { projeto, projetos: [projeto], agente, perfis: [], assistente, gravando: false, botaoMic: null, onAba: nada, onAbrir: nada, onRemovido: nada, onEntrar: nada, onContas: nada, onVoltar: nada, missoes: dados, onProxima: nada, onMissoes: nada, onExercicios: nada }));
}

test("projeto seu, sem missão: o guia diz isso e leva à trilha", async () => {
  const { MISSAO_DE_TESTE } = await import("./ensino/missao-de-teste.js");
  const html = await telaDoProjeto(await missoes());
  for (const p of MISSAO_DE_TESTE.passos) assert.ok(!html.includes(p.titulo), p.titulo);
  assert.match(html, /Este projeto não tem missão/);
  assert.match(html, /Ver as missões/);
});

test("com guia: o passo de agora mostra o que fazer, o motivo, a dica e o pedido pronto", async () => {
  const html = await telaDoProjeto(await missoes([andamento()]));
  assert.match(html, /1 de 4 passos feitos/);
  assert.match(html, /Passo 2 de 4/);
  for (const t of ["Por quê:", "Ver uma dica", "Levar para a conversa", "Peça a página"]) assert.ok(html.includes(t), t);
});

test("sem guia: a mesma tela, com a esfera e os passos que a prova fechou", async () => {
  const html = await telaDoProjeto(await missoes([andamento()], false));
  assert.match(html, /1 de 4 passos feitos/);
  assert.match(html, /<canvas/);
  for (const t of ["Por quê:", "Levar para a conversa", "Ver uma dica"]) assert.ok(!html.includes(t), t);
  assert.match(html, /Já fiz: Teste cada item/); // o que só o aluno sabe ele ainda marca
});

test("fim da missão: comemora e mostra a próxima da trilha", async () => {
  const html = await telaDoProjeto(await missoes([andamento({ feitos: [0, 1, 2, 3], atual: -1, terminou: true })]));
  assert.match(html, /Missão completa/);
  assert.match(html, /A próxima da trilha é Três versões no GitHub/);
});

test("Missões: a semana 1 dá para começar; as sem missão escrita aparecem como ainda não disponíveis", async () => {
  const { Missoes } = await vite.ssrLoadModule("/src/components/Missoes.tsx");
  const dados = await missoes([andamento()]);
  const html: string = renderToStaticMarkup(createElement(Missoes, { dados, projetos: [projeto], onComecar: nada, onAbrir: nada }));
  assert.match(html, /Em Loja\. Falta: Peça a página/);
  assert.match(html, /Começar de novo: Sua primeira página/);
  assert.match(html, /Começar: Três versões no GitHub/);
  const depois = html.slice(html.indexOf("Ainda não disponíveis"));
  assert.equal(depois.match(/<li/g)?.length, dados.semanas.filter((s: { missoes: unknown[] }) => !s.missoes.length).length);
  assert.ok(!depois.includes("<button"));
});

test("montarMissoes: próxima, continuar, terminada e progresso de missão que este Codey não tem", async () => {
  const d = await missoes([andamento({ feitos: [0, 1, 2, 3], atual: -1, terminou: true }), andamento({ projetoId: "outro" }), andamento({ projetoId: "x", missao: "s99-m1" })]);
  assert.equal(d.andamentos.length, 2);
  assert.deepEqual(d.emAndamento.map((m: { projetoId: string }) => m.projetoId), ["outro"]);
  assert.ok(d.terminada("s01-m1"));
  assert.equal(d.proxima()?.id, "s01-m2");
  assert.equal(d.proxima("s01-m2")?.id, undefined);
  assert.equal(d.projetoAnterior("s01-m2"), "loja");
});

test("anel da missão: sem guia os passos feitos acendem igual, só não aponta o de agora", async () => {
  const { anelDaMissao } = await import("./ensino/anel.js");
  const m = (await missoes([andamento()])).doProjeto("loja");
  assert.deepEqual(anelDaMissao(true, m), { total: 4, atual: 1, feitos: [0] });
  assert.deepEqual(anelDaMissao(false, m), { total: 4, atual: -1, feitos: [0] });
  assert.equal(anelDaMissao(true, undefined), undefined);
});

test("próximo passo: reconhece as formas de perguntar e deixa os pedidos de verdade para a IA", async () => {
  const { pedeProximoPasso } = await import("./jarvis/proximo-passo.js");
  for (const t of ["Próximo passo", "Codey, qual é o próximo passo?", "o que eu faço agora?", "Qual a minha próxima missão, por favor", "e agora?"]) assert.ok(pedeProximoPasso(t), t);
  for (const t of ["Faça o próximo passo do plano", "crie um botão de próximo passo", "agora mude a cor", "próximo passo: criar o rodapé"]) assert.ok(!pedeProximoPasso(t), t);
});

test("pedido no Início: o comando aparece inteiro e com a marca que o teclado procura", async () => {
  const { Central } = await vite.ssrLoadModule("/src/components/Central.tsx");
  const html = renderToStaticMarkup(createElement(Central, { projetos: [projeto], perfis: [], assistente, conectado: true, onEscolher: nada, onMic: nada, onAbrir: nada, onNovo: nada, onProjetos: nada, onBaixarVoz: nada, semConta: false, onContas: nada, missoes: await missoes(), onContinuar: nada, onComecar: nada, onMissoes: nada, reserva: 0 }));
  assert.match(html, /<code[^>]*>[^<]*rm -rf segredo-no-fim[^<]*<\/code>/);
  assert.match(html, /data-pid="p1"/);
});

test("Enter e Esc: só o pedido que está na tela; sem pedido à vista, nada", async () => {
  const { pedidoDaTela } = await vite.ssrLoadModule("/src/lib/projetos.ts");
  assert.deepEqual(pedidoDaTela([projeto], "p1"), { projeto: "loja", provedor: "claude", pid: "p1" });
  assert.equal(pedidoDaTela([projeto], undefined), undefined);
  assert.equal(pedidoDaTela([projeto], "outro"), undefined);
});

test("legenda nunca sobe na esfera, em qualquer altura de janela e de legenda", async () => {
  const { posicoes } = await vite.ssrLoadModule("/src/lib/orbita.ts");
  for (const [w, h] of [[1280, 560], [1280, 620], [1920, 900], [1000, 480]])
    for (const leg of [60, 120, 180, 260, 340, 420]) {
      const p = posicoes(w, h, 3, leg);
      if (p.cabe) assert.ok(p.legenda >= p.base && p.cy - p.r * 1.5 >= 60, `${w}x${h}, legenda de ${leg}`);
      assert.ok(p.legenda + leg <= h || p.legenda === 0);
    }
  const solta = posicoes(1280, 560, 3, 60); // com espaço, o desenho aprovado não muda
  assert.equal(solta.cy, 560 * 0.43);
});

test("projeto sem conversa: IA abaixo das abas, esfera livre e legenda acima da barra de escrever", async () => {
  const { lugaresDoProjeto } = await vite.ssrLoadModule("/src/lib/orbita.ts");
  for (const [w, h] of [[998, 648], [1280, 648], [1280, 560], [1640, 1008], [1000, 480]])
    for (const n of [1, 2, 3])
      for (const leg of [60, 110, 180])
        for (const pe of [78, 220]) {
          const l = lugaresDoProjeto(w, h, n, false, leg, pe);
          const caso = `${w}x${h}, ${n} IAs, legenda ${leg}, barra ${pe}`;
          for (const pt of l.pontos) assert.ok(pt.y >= 88, caso);
          if (!l.cabe) continue;
          assert.ok(l.legenda + leg <= h - pe, caso);
          assert.ok(l.cy - l.r * 1.5 >= 118 && l.legenda >= l.cy + l.r * 1.75, caso);
        }
  assert.ok(lugaresDoProjeto(998, 648, 1, false, 100, 78).cabe);
  assert.equal(lugaresDoProjeto(1640, 1008, 1, false, 100, 78).cy, 1008 * 0.43); // com espaço, nada muda
});

test("retorno do exercício tem altura certa antes de a imagem chegar (senão o fim fica cortado)", () => {
  const css = readFileSync(new URL("../web/src/telas.css", import.meta.url), "utf8");
  assert.match(css, /\.retorno img \{[^}]*[^-]height: \d+px/);
});

test("gaveta aberta: o Tab dá a volta dentro dela", async () => {
  const { voltaDoFoco } = await vite.ssrLoadModule("/src/lib/foco.ts");
  assert.deepEqual([voltaDoFoco(3, 2, false), voltaDoFoco(3, 0, true), voltaDoFoco(3, 1, false), voltaDoFoco(3, -1, false), voltaDoFoco(0, -1, false)], [0, 2, undefined, 0, undefined]);
});

test("segredo barrado: a tela diz arquivo, linha e o que fazer, e avisa quem usa leitor de tela", async () => {
  const { RecadoNaTela } = await vite.ssrLoadModule("/src/components/Historico.tsx");
  const achados = [{ arquivo: "app.js", linha: 3, tipo: "senha", amostra: "ab••••••" }];
  const recado = { tom: "ruim", texto: "Achei 1 segredo no projeto. A versão não foi salva.", achados, pedido: { rotulo: "Pedir para a IA tirar", texto: "x" } };
  const html = renderToStaticMarkup(createElement(RecadoNaTela, { recado, onPedir: nada }));
  for (const t of ['role="alert"', "app.js", "linha 3", "ab••••••", "Tire do arquivo", "codey: nao e segredo", "Pedir para a IA tirar"]) assert.ok(html.includes(t), t);
});
