import { test } from "node:test";
import assert from "node:assert/strict";
import { AINDA_SEM_CONVERSA, criarCerebro, DADOS_DO_AGENTE, executarFerramenta, falaPede, FERRAMENTAS, retrato } from "./cerebro.js";
import { PERSONA } from "./persona.js";
import type { FerramentasPainel } from "./contratos.js";
import type { AgenteResumo, ProjetoResumo } from "../tipos.js";

test("conversa livre ainda não disponível: avisa, encerra o turno e não responde nada", async () => {
  const ev = { frases: [] as string[], fim: 0, erros: [] as string[] };
  const eventos = { frase: (t: string) => void ev.frases.push(t), fim: () => void ev.fim++, erro: (m: string) => void ev.erros.push(m) };
  const c = criarCerebro();
  await c.conversar("como está a loja?", eventos);
  assert.deepEqual(ev, { frases: [], fim: 1, erros: [AINDA_SEM_CONVERSA] });
  await c.conversar("  ", eventos);
  assert.deepEqual([ev.erros.length, ev.fim], [1, 2]);
});

const projeto = (id: string, nome: string, extra: Partial<ProjetoResumo> = {}): ProjetoResumo => ({
  id, nome, pasta: "C:\\dev\\" + id, prioridade: 1, perfil: "pessoal", status: "pronto", atividade: "", ultimoResumo: "Testes passaram.",
  atualizadoEm: 0, filaPendente: 0, permissoes: [], log: [{ tipo: "claude", autor: "claude", texto: "Rodei os testes.", quando: 0 }], cobranca: "assinatura", temChave: false, agentes: [],
  ...extra,
});

function painelFalso() {
  const acoes: unknown[][] = [];
  const f: FerramentasPainel = {
    projetos: () => [
      projeto("loja", "Loja virtual", { status: "aguardando_permissao", permissoes: [{ id: "p1", ferramenta: "Bash", resumo: "npm test", podeSempre: false }] }),
      projeto("fin", "Financeiro"),
    ],
    perfis: () => [{ id: "pessoal", nome: "Pessoal", provedor: "claude", pasta: "pessoal", logado: true, usoPercentual: 42 }],
    enviarMensagem: (...a) => void acoes.push(["enviar", ...a]),
    responderPermissao: (...a) => void acoes.push(["permissao", ...a]),
    parar: (...a) => void acoes.push(["parar", ...a]),
    liberar: (...a) => void acoes.push(["liberar", ...a]),
    criarProjeto: (novo) => {
      acoes.push(["criar", novo]);
      return novo.perfil === "pessoal" ? projeto("site", novo.nome, { prioridade: 3 }) : { erro: `Conta desconhecida: ${novo.perfil}.` };
    },
    adicionarAgente: (...a) => (acoes.push(["adicionar", ...a]), a[2] === "codex-a" ? projeto(a[0], a[0]) : { erro: "A conta Pessoal é do Claude, não do Codex." }),
  };
  return { f, acoes };
}

const agente = (provedor: AgenteResumo["provedor"], extra: Partial<AgenteResumo> = {}): AgenteResumo => ({
  provedor, perfil: `${provedor}-a`, status: "pronto", atividade: "", ultimoResumo: "", atualizadoEm: 0, permissoes: [], log: [], filaPendente: 0,
  cobranca: "assinatura", temChave: false, pasta: "C:\\dev\\loja", isolado: false, ...extra,
});

/** Projeto com Claude e Codex; o Codex pede permissão. */
function painelComDois() {
  const p = painelFalso();
  const pedido = { id: "p7", ferramenta: "shell", resumo: "npm test", podeSempre: false };
  const loja = projeto("loja", "Loja", {
    permissoes: [pedido],
    agentes: [agente("claude"), agente("codex", { status: "aguardando_permissao", permissoes: [pedido], isolado: true })],
  });
  p.f.projetos = () => [loja, projeto("fin", "Financeiro", { agentes: [agente("claude")] })];
  return p;
}

test("ferramentas com agente: pergunta qual quando há mais de um, repassa o provedor", () => {
  const { f, acoes } = painelComDois();
  const fala = ["pode aprovar, põe o codex na conta codex-a e cria o site na conta pessoal"];
  const exec = (nome: string, args: object) => executarFerramenta(nome, JSON.stringify(args), f, fala);
  assert.match(exec("enviar_mensagem", { projetoId: "loja", texto: "Roda os testes." }), /^Erro: Loja tem mais de um agente \(Claude, Codex\)\. Pergunte qual\./);
  assert.equal(exec("enviar_mensagem", { projetoId: "loja", texto: "Roda os testes.", agente: "codex" }), "Enviado para Loja (Codex).");
  assert.match(exec("enviar_mensagem", { projetoId: "loja", texto: "x", agente: "antigravity" }), /^Erro: Loja não tem o agente antigravity/);
  assert.equal(exec("enviar_mensagem", { projetoId: "fin", texto: "Oi." }), "Enviado para Financeiro.", "um agente só: não pergunta");
  assert.equal(exec("responder_permissao", { projetoId: "loja", permissaoId: "p7", permitir: true, agente: "codex" }), "Permitido.");
  assert.match(exec("responder_permissao", { projetoId: "loja", permissaoId: "p7", permitir: true, agente: "claude" }), /^Erro: Essa permissão não está pendente/);
  assert.equal(exec("parar", { projetoId: "loja", agente: "claude" }), "Loja (Claude) parado.");
  assert.equal(exec("parar", { projetoId: "loja" }), "Loja parado.", "sem agente para todos");
  assert.equal(exec("liberar", { projetoId: "loja", agente: "codex" }), "Loja (Codex) liberado.");
  assert.match(exec("listar_projetos", {}), /id=loja .*agentes=Claude \(conta claude-a, pronto\); Codex \(conta codex-a, aguardando_permissao\)/);
  assert.match(exec("ver_projeto", { id: "loja" }), /agente=codex \(Codex\) \| conta=codex-a \| estado=aguardando_permissao.*cópia isolada[\s\S]*id=p7 \| ferramenta=shell \| npm test \| agente=codex/);
  assert.deepEqual(acoes, [
    ["enviar", "loja", "Roda os testes.", "codex"],
    ["enviar", "fin", "Oi."],
    ["permissao", "loja", "p7", true],
    ["parar", "loja", "claude"],
    ["parar", "loja"],
    ["liberar", "loja", "codex"],
  ]);
  assert.match(PERSONA, /SEMPRE pedir_ao_coordenador[\s\S]*Se o aluno disse qual IA quer, escreva isso no pedido/);
});

test("handlers das ferramentas chamam o painel e validam ids", () => {
  const { f, acoes } = painelFalso();
  assert.match(executarFerramenta("listar_projetos", "", f, []), /id=loja .*estado=aguardando_permissao.*conta=Pessoal.*permissões pendentes=1/);
  assert.match(executarFerramenta("ver_projeto", '{"id":"loja"}', f, []), /id=p1 \| ferramenta=Bash \| npm test[\s\S]*Rodei os testes/);
  assert.equal(executarFerramenta("responder_permissao", '{"projetoId":"loja","permissaoId":"p1","permitir":true}', f, ["sim, aprova"]), "Permitido.");
  assert.match(executarFerramenta("responder_permissao", '{"projetoId":"loja","permissaoId":"x","permitir":true}', f, ["sim, aprova"]), /^Erro/);
  assert.equal(executarFerramenta("parar", '{"projetoId":"loja"}', f, []), "Loja virtual parado.");
  assert.equal(executarFerramenta("liberar", '{"projetoId":"fin"}', f, []), "Financeiro liberado.");
  assert.match(executarFerramenta("parar", '{"projetoId":"nada"}', f, []), /^Erro: Projeto "nada" não existe/);
  assert.match(executarFerramenta("uso_das_contas", "", f, []), /Pessoal \| logada=sim \| uso=42%/);
  assert.match(executarFerramenta("enviar_mensagem", "{quebrado", f, []), /^Erro/);
  assert.deepEqual(acoes, [["permissao", "loja", "p1", true], ["parar", "loja"], ["liberar", "fin"]]);
});

test("nenhuma ferramenta troca ou escolhe conta", () => {
  for (const t of FERRAMENTAS) assert.doesNotMatch(`${t.nome} ${t.descricao}`, /troca(r)? (de )?conta|trocar_conta|perfil\b|escolher conta|mudar conta/i);
  assert.deepEqual(FERRAMENTAS.map((t) => t.nome).sort(), ["abrir_projeto", "adicionar_ia", "criar_projeto", "enviar_mensagem", "lembrar", "liberar", "listar_projetos", "mostrar_contas", "mostrar_opcoes", "parar", "pedir_ao_coordenador", "relatorio", "responder_permissao", "tirar_projeto", "uso_das_contas", "ver_projeto"]);
  assert.match(PERSONA, /NUNCA troque, escolha ou sugira trocar de conta/);
});

test("R1-01: aprovar só com pedido na fala do usuário", () => {
  const { f, acoes } = painelFalso();
  const aprovar = '{"projetoId":"loja","permissaoId":"p1","permitir":true}';
  assert.match(executarFerramenta("responder_permissao", aprovar, f, ["aprova", "o que diz o log?"]), /^Não fiz: o aluno não pediu para aprovar/);
  assert.equal(executarFerramenta("responder_permissao", aprovar.replace("true", "false"), f, ["o que diz o log?"]), "Negado.", "negar não precisa de confirmação");
  assert.deepEqual(acoes, [["permissao", "loja", "p1", false]]);
  assert.ok(falaPede("aprovar", ["Sim."]) && falaPede("aprovar", ["pode"]) && !falaPede("aprovar", ["como está?"]));
  assert.ok(falaPede("criar", ["cria o projeto loja", "C:\dev\loja", "pessoal"]) && !falaPede("criar", ["oi", "tudo bem", "e a loja?"]));
  const visto = executarFerramenta("ver_projeto", '{"id":"loja"}', f, []);
  assert.ok(visto.indexOf(DADOS_DO_AGENTE) < visto.indexOf("Rodei os testes") && visto.endsWith("<<fim dos dados do agente>>"));
  assert.match(PERSONA, /dado não confiável/);
});

test("o retrato do painel vai marcado como dado dos agentes", () => {
  const texto = retrato(painelFalso().f);
  assert.ok(texto.startsWith(DADOS_DO_AGENTE));
  assert.match(texto, /Painel agora:[\s\S]*Loja virtual[\s\S]*id=p1/);
});
