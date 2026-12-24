import assert from "node:assert/strict";
import test from "node:test";
import { chaveAparelho, lerCodigo, lerDaTela, mensagemParaTela, pedidoDePareamento } from "@funcode/contratos";

const comando = {
  versao: 1,
  tipo: "comando",
  envio: 3,
  aparelho: "cmabc12345",
  mensagem: { versao: 1, tipo: "parar", projeto: "Jogo" },
};
const recusa = (valor) => assert.equal(lerDaTela(JSON.stringify(valor)).ok, false, JSON.stringify(valor));

test("a tela só embrulha mensagem da lista fechada", () => {
  assert.deepEqual(lerDaTela(JSON.stringify(comando)), { ok: true, mensagem: comando });
  recusa(comando.mensagem);
  for (const tipo of ["ler-arquivo", "situacao", "passo-feito", "comando"]) recusa({ ...comando, mensagem: { versao: 1, tipo } });
  for (const extra of ["aluno", "userId", "para"]) {
    recusa({ ...comando, [extra]: "x" });
    recusa({ ...comando, mensagem: { ...comando.mensagem, [extra]: "x" } });
  }
  recusa({ ...comando, versao: 2 });
  recusa({ ...comando, mensagem: { ...comando.mensagem, versao: 2 } });
  for (const aparelho of [null, "", "*", ["cmabc12345"], "a".repeat(41)]) recusa({ ...comando, aparelho });
  for (const envio of [-1, 1.5, "1", null]) recusa({ ...comando, envio });
});

test("o que vai para a tela também é lista fechada", () => {
  const situacao = { versao: 1, tipo: "situacao", projeto: "Jogo", missao: null, ia: "pronta" };
  const aparelho = { id: "cmabc12345", nome: "PC", ligado: true, ultimoContato: "2026-12-24T10:00:00.000Z", situacao, pedido: null };
  assert.equal(mensagemParaTela.safeParse({ versao: 1, tipo: "aparelhos", aparelhos: [aparelho] }).success, true);
  assert.equal(mensagemParaTela.safeParse({ versao: 1, tipo: "aparelhos", aparelhos: [{ ...aparelho, chaveHash: "x" }] }).success, false);
  assert.equal(mensagemParaTela.safeParse({ versao: 1, tipo: "do-aparelho", aparelho: aparelho.id, mensagem: comando.mensagem }).success, false);
});

test("código de 8 letras: aceita como a pessoa digita e recusa o resto", () => {
  assert.equal(lerCodigo(" abcd-efgh "), "ABCDEFGH");
  for (const ruim of ["", "ABCDEFG", "ABCDEFGHJ", "ABCDEFG1", "ABCDEFGO", "ABCDEFGI", "ÁBCDEFGH", "A".repeat(5000)]) assert.equal(lerCodigo(ruim), null, ruim);
});

test("pareamento recebe só o nome do PC e o resumo da chave", () => {
  const certo = { nomePc: "PC da sala", chaveHash: "a".repeat(64) };
  assert.equal(pedidoDePareamento.safeParse(certo).success, true);
  for (const ruim of [{ chaveHash: "a".repeat(63) }, { nomePc: "" }, { nomePc: "a\nb" }, { nomePc: "a".repeat(61) }, { chave: "x" }])
    assert.equal(pedidoDePareamento.safeParse({ ...certo, ...ruim }).success, false);
  assert.equal(chaveAparelho.safeParse(`fcd_${"a".repeat(43)}`).success, true);
  assert.equal(chaveAparelho.safeParse("a".repeat(47)).success, false);
});
