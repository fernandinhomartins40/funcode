import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { exercicio, missao, painel } from "@funcode/contratos";

// O exemplo vem do próprio plano: se um mudar sem o outro, o teste avisa.
const plano = readFileSync(new URL("../../../docs/PLANO.md", import.meta.url), "utf8");
const exemplo = () => JSON.parse(plano.match(/```json\r?\n([\s\S]*?)```/)[1]);

const aceita = (esquema, valor) => assert.deepEqual(esquema.parse(valor), valor);
const recusa = (esquema, valor, porque) => assert.equal(esquema.safeParse(valor).success, false, porque);
const comProva = (prova) => {
  const m = exemplo();
  m.passos[0].prova = prova;
  return m;
};

test("aceita a missão da seção 7 do plano, tal como está lá", () => {
  assert.equal(exemplo().id, "s07-m1");
  aceita(missao, exemplo());
});

test("aceita todos os tipos de prova", () => {
  for (const prova of [
    { tipo: "abriu", onde: "codigo" },
    { tipo: "valor-mudou", chave: "corDaNave" },
    { tipo: "arquivo-contem", arquivo: "src/página.js", texto: "requestAnimationFrame(" },
    { tipo: "arquivo-contem", arquivo: ".github/workflows/publicar.yml", texto: "npm test" },
    { tipo: "portao-verde" },
    { tipo: "salvou-github" },
    { tipo: "publicou" },
    { tipo: "marcou" },
  ])
    aceita(missao, comProva(prova));
});

test("recusa campo extra na missão, no passo e na prova", () => {
  recusa(missao, { ...exemplo(), autor: "x" });
  const noPasso = exemplo();
  noPasso.passos[0].video = "x";
  recusa(missao, noPasso);
  recusa(missao, comProva({ tipo: "valor-mudou", chave: "velocidade", comando: "x" }));
  recusa(missao, comProva({ tipo: "portao-verde", arquivo: "x" }));
});

test("recusa prova desconhecida, incompleta ou com nome perigoso", () => {
  recusa(missao, comProva({ tipo: "rodou-comando" }));
  recusa(missao, comProva({ tipo: "valor-mudou" }));
  for (const chave of ["class", "a-b", "a;b", "__proto__", "Velocidade", ""])
    recusa(missao, comProva({ tipo: "valor-mudou", chave }), chave);
});

test("a prova só olha arquivo de dentro do projeto, e nunca o .env", () => {
  for (const arquivo of [
    "../segredo.txt",
    "src/../../x",
    "src/.. /x",
    "/etc/passwd",
    "C:/Users/x",
    "C:\\x",
    "\\\\servidor\\x",
    "src//x",
    "app.js:oculto",
    "~/x",
    ".env",
    "api/.ENV.local",
    "",
  ])
    recusa(missao, comProva({ tipo: "arquivo-contem", arquivo, texto: "x" }), arquivo);
  aceita(missao, comProva({ tipo: "arquivo-contem", arquivo: ".env.example", texto: "SENHA=" }));
});

test("recusa texto grande demais, vazio e lista sem limite na missão", () => {
  const m = exemplo();
  recusa(missao, { ...m, titulo: "a".repeat(81) });
  recusa(missao, { ...m, titulo: "  " });
  recusa(missao, { ...m, passos: [] });
  recusa(missao, { ...m, passos: Array(21).fill(m.passos[0]) });
  recusa(missao, { ...m, passos: [{ ...m.passos[0], pedidoPronto: "a".repeat(2001) }] });
  recusa(missao, { ...m, exercicios: ["s07-e1", "s07-e1"] });
  for (const id of ["s13-m1", "s00-m1", "s7-m1", "s07-m0", "s07-m1\n", "../s07-m1"]) recusa(missao, { ...m, id }, id);
});

const base = { id: "s07-e1", versao: 1, enunciado: "Pergunta?", explicacao: "Porque sim.", dica: "Olhe de novo." };
const exercicios = {
  caca: {
    ...base,
    tipo: "caca-ao-erro",
    codigo: "for (const a of asteroides) {\n  if (!bateu(nave, a)) {\n    fimDeJogo()\n  }\n}",
    linhaErrada: 2,
  },
  preveja: {
    ...base,
    tipo: "preveja-o-resultado",
    codigo: 'const cores = ["roxo", "lima", "preto"]',
    opcoes: ["roxo", "lima"],
    correta: "lima",
  },
  conceito: {
    ...base,
    tipo: "preveja-o-resultado",
    enunciado: "O botão apagar só aparece para o dono. Está protegido?",
    codigo: null,
    opcoes: ["Sim", "Não. A regra precisa estar no banco"],
    correta: "Não. A regra precisa estar no banco",
  },
  complete: {
    ...base,
    tipo: "complete",
    codigo: "asteroide.y += velocidade * ____;",
    opcoes: ["delta", "agora"],
    correta: "delta",
  },
  ordene: { ...base, tipo: "ordene", itens: ["ler", "mover", "desenhar"] },
};

test("aceita os quatro tipos de exercício e recusa campo extra em cada um", () => {
  for (const e of Object.values(exercicios)) {
    aceita(exercicio, e);
    recusa(exercicio, { ...e, extra: 1 });
    recusa(exercicio, { ...e, enunciado: "a".repeat(501) });
  }
  recusa(exercicio, { ...exercicios.ordene, tipo: "dissertativa" });
});

test("recusa exercício sem resposta possível", () => {
  recusa(exercicio, { ...exercicios.caca, linhaErrada: 6 });
  recusa(exercicio, { ...exercicios.caca, linhaErrada: 0 });
  recusa(exercicio, { ...exercicios.preveja, correta: "azul" });
  recusa(exercicio, { ...exercicios.preveja, opcoes: ["lima", "lima"] });
  recusa(exercicio, { ...exercicios.complete, codigo: "sem lacuna" });
  recusa(exercicio, { ...exercicios.complete, codigo: "____ e ____" });
  recusa(exercicio, { ...exercicios.ordene, itens: ["ler", "ler", "mover"] });
});

const comum = (chave) => ({ chave, rotulo: "Rótulo", explicacao: "O que faz." });
const controles = [
  { ...comum("velocidade"), tipo: "numero", minimo: 40, maximo: 320, passo: 10 },
  { ...comum("corDaNave"), tipo: "cor" },
  { ...comum("titulo"), tipo: "texto", tamanhoMaximo: 60 },
  { ...comum("estrela"), tipo: "liga-desliga" },
  { ...comum("nivel"), tipo: "escolha", opcoes: ["fácil", "difícil"] },
];

test("aceita o painel com todos os controles", () => aceita(painel, { versao: 1, controles }));

test("recusa painel com campo extra, chave repetida ou limites impossíveis", () => {
  const [numero, cor] = controles;
  const com = (...c) => ({ versao: 1, controles: c });
  recusa(painel, { ...com(cor), arquivo: "outro.js" });
  for (const c of controles) recusa(painel, com({ ...c, arquivo: "outro.js" }));
  recusa(painel, com(cor, cor));
  recusa(painel, com({ ...cor, tipo: "comando" }));
  recusa(painel, com({ ...cor, rotulo: "a".repeat(41) }));
  recusa(painel, com({ ...numero, minimo: 400 }));
  recusa(painel, com({ ...numero, passo: 0 }));
  recusa(painel, com({ ...numero, passo: 1000 }));
});
