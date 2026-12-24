import assert from "node:assert/strict";
import test from "node:test";
import {
  lerDaNuvem,
  lerDoCodey,
  limparParaNuvem,
  MAXIMO_BYTES_MENSAGEM,
  mensagemDaNuvem,
  mensagemDoCodey,
} from "@funcode/contratos";

const pedido = "3f2b8c1e-5d4a-4b6f-9a7e-1c2d3e4f5a6b";
const missao = { id: "s07-m1", versao: 1, passo: 2 };
const doCodey = {
  situacao: { versao: 1, tipo: "situacao", projeto: "Corrida espacial", missao, ia: "trabalhando" },
  fala: { versao: 1, tipo: "fala", autor: "ia", texto: "Vou criar o placar.\nMuda jogo.js e/ou placar.js." },
  pedido: { versao: 1, tipo: "pedido", pedido, acao: "mudar-arquivo", resumo: "Codex quer mudar jogo.js" },
  "passo-feito": {
    versao: 1,
    tipo: "passo-feito",
    projeto: "Corrida espacial",
    missao,
    comGuia: true,
    feitoEm: "2026-12-22T13:00:00.000Z",
  },
};
const daNuvem = {
  "responder-pedido": { versao: 1, tipo: "responder-pedido", pedido, resposta: "permitir" },
  "mandar-mensagem": { versao: 1, tipo: "mandar-mensagem", projeto: "Corrida espacial", texto: "Coloque um placar com os 10 melhores" },
  parar: { versao: 1, tipo: "parar", projeto: "Corrida espacial" },
  "abrir-missao": { versao: 1, tipo: "abrir-missao", missao: { id: "s07-m1", versao: 1 } },
};
const lados = [
  { ler: lerDoCodey, esquema: mensagemDoCodey, exemplos: doCodey, outros: daNuvem },
  { ler: lerDaNuvem, esquema: mensagemDaNuvem, exemplos: daNuvem, outros: doCodey },
];
const recusa = (ler, valor, motivo = "mensagem-invalida") =>
  assert.deepEqual(ler(typeof valor === "string" ? valor : JSON.stringify(valor)), { ok: false, motivo });

test("a lista é exatamente a da seção 6 do plano", () => {
  for (const { esquema, exemplos } of lados)
    assert.deepEqual(
      esquema.options.map((o) => o.shape.tipo.value),
      Object.keys(exemplos),
    );
});

test("aceita cada mensagem no sentido dela, em texto ou em bytes, e recusa no outro", () => {
  for (const { ler, exemplos, outros } of lados) {
    for (const mensagem of Object.values(exemplos)) {
      assert.deepEqual(ler(JSON.stringify(mensagem)), { ok: true, mensagem });
      assert.deepEqual(ler(Buffer.from(JSON.stringify(mensagem))), { ok: true, mensagem });
    }
    for (const mensagem of Object.values(outros)) recusa(ler, mensagem);
  }
  assert.equal(lerDoCodey(JSON.stringify({ ...doCodey.situacao, projeto: null, missao: null })).ok, true);
});

test("recusa mensagem desconhecida", () => {
  for (const { ler } of lados)
    for (const tipo of ["ler-arquivo", "rodar-comando", "trocar-conta", "configurar", "pedir", "", "toString", null, 1])
      recusa(ler, { versao: 1, tipo });
});

test("recusa campo extra, também no objeto de dentro", () => {
  for (const { ler, exemplos } of lados)
    for (const mensagem of Object.values(exemplos)) {
      for (const extra of ["aluno", "aparelho", "arquivo", "comando", "caminho"])
        recusa(ler, { ...mensagem, [extra]: "x" });
      if (mensagem.missao) recusa(ler, { ...mensagem, missao: { ...mensagem.missao, arquivo: "x" } });
    }
  recusa(lerDaNuvem, '{"versao":1,"tipo":"parar","projeto":"Jogo","__proto__":{"comando":"x"}}');
});

test("recusa campo faltando", () => {
  for (const { ler, exemplos } of lados)
    for (const mensagem of Object.values(exemplos))
      for (const campo of Object.keys(mensagem)) {
        const { [campo]: _, ...resto } = mensagem;
        recusa(ler, resto);
      }
});

test("mandar-mensagem e parar dizem o projeto, e só pelo nome", () => {
  for (const mensagem of [daNuvem["mandar-mensagem"], daNuvem.parar])
    for (const projeto of [undefined, null, "", " ", "C:\\jogo", "../outro", "a".repeat(81)]) recusa(lerDaNuvem, { ...mensagem, projeto });
});

test("recusa outra versão do protocolo", () => {
  for (const { ler, exemplos } of lados)
    for (const mensagem of Object.values(exemplos))
      for (const versao of [0, 2, "1", null]) recusa(ler, { ...mensagem, versao }, "versao-desconhecida");
});

test("recusa texto grande demais em cada campo", () => {
  recusa(lerDoCodey, { ...doCodey.situacao, projeto: "a".repeat(81) });
  recusa(lerDoCodey, { ...doCodey.fala, texto: "a".repeat(2001) });
  recusa(lerDoCodey, { ...doCodey.pedido, resumo: "a".repeat(301) });
  recusa(lerDaNuvem, { ...daNuvem["mandar-mensagem"], texto: "a".repeat(2001) });
  recusa(lerDaNuvem, { ...daNuvem["mandar-mensagem"], texto: " \n " });
});

test("o limite do texto bruto é em bytes e vem antes do JSON.parse", () => {
  const json = JSON.stringify(daNuvem.parar);
  const noLimite = json + " ".repeat(MAXIMO_BYTES_MENSAGEM - json.length);
  for (const { ler } of lados) {
    // Nem é JSON: se o parse viesse antes, o motivo seria outro.
    recusa(ler, "x".repeat(MAXIMO_BYTES_MENSAGEM + 1), "grande-demais");
    recusa(ler, "é".repeat(MAXIMO_BYTES_MENSAGEM / 2 + 1), "grande-demais");
    assert.equal(ler(Buffer.alloc(MAXIMO_BYTES_MENSAGEM + 1)).motivo, "grande-demais");
    recusa(ler, "x".repeat(MAXIMO_BYTES_MENSAGEM), "json-invalido");
  }
  assert.equal(lerDaNuvem(noLimite).ok, true);
  recusa(lerDaNuvem, noLimite + " ", "grande-demais");
});

test("toda mensagem válida cabe no limite de bytes, até no pior caso", () => {
  for (const c of ["漢", '"', "\n", "\uD800"]) {
    const texto = "a" + c.repeat(1999);
    assert.equal(lerDoCodey(JSON.stringify({ ...doCodey.fala, texto })).ok, true);
    assert.equal(lerDaNuvem(JSON.stringify({ ...daNuvem["mandar-mensagem"], texto })).ok, true);
  }
});

test("JSON inválido ou que não é objeto é recusado sem lançar erro", () => {
  for (const { ler } of lados) {
    for (const bruto of ["", "{", "undefined", "[".repeat(16000)]) recusa(ler, bruto, "json-invalido");
    for (const bruto of ["null", "1", '"parar"', "[]", "{}"]) recusa(ler, bruto);
    assert.equal(ler(Uint8Array.of(0x22, 0xff, 0x22)).motivo, "json-invalido");
  }
});

const perigosos = [
  "Veja:\n```js\nconst senha = 1\n```\nPronto.",
  "Sem fechar ```const a = 1",
  "~~~\ncodigo\n~~~",
  "Salvei em C:\\Users\\Ana Maria\\jogo\\app.js",
  "Salvei em c:/Users/Ana/jogo",
  'Abra "\\\\servidor\\pasta" agora',
  "Está em /home/ana/jogo",
  "Está em /c/Users/ana",
  "Está em (~/jogo)",
  "Pasta:/home/ana/jogo",
  "file:///C:/Users/ana",
  "`\u0000``escondido",
];

test("bloco de código e caminho do computador não sobem para a nuvem", () => {
  for (const texto of perigosos) {
    recusa(lerDoCodey, { ...doCodey.fala, texto });
    recusa(lerDoCodey, { ...doCodey.pedido, resumo: texto });
    const limpo = limparParaNuvem(texto);
    assert.equal(lerDoCodey(JSON.stringify({ ...doCodey.fala, texto: limpo })).ok, true, limpo);
    assert.doesNotMatch(limpo, /senha|const|Ana|Maria|servidor|escondido/i);
  }
  for (const projeto of ["C:\\jogo", "/home/ana", "pasta/jogo", "a\nb"]) recusa(lerDoCodey, { ...doCodey.situacao, projeto });
});

test("a limpeza não estraga texto comum e respeita o tamanho", () => {
  for (const texto of ["Abra https://funcode.com.br/a/b e veja.", "Use e/ou no src/app.js", "Nota: 10/10 às 10:30"]) {
    assert.equal(limparParaNuvem(texto), texto);
    assert.equal(lerDoCodey(JSON.stringify({ ...doCodey.fala, texto })).ok, true, texto);
  }
  assert.equal(limparParaNuvem("a".repeat(5000)).length, 2000);
  assert.equal(limparParaNuvem("ab😀", 3), "ab");
});

test("a nuvem não manda comando do CLI nem caractere de controle", () => {
  for (const texto of ["/logout", "  /login", "\n/model x", "!rm -rf .", "oi\u001b[2J", "oi\u202Eexe"])
    recusa(lerDaNuvem, { ...daNuvem["mandar-mensagem"], texto });
  recusa(lerDaNuvem, { ...daNuvem["responder-pedido"], resposta: "sempre" });
  recusa(lerDaNuvem, { ...daNuvem["abrir-missao"], missao: { id: "../../x", versao: 1 } });
});
