import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { cofreFalso } from "./ponte-falsa.js";
import { CHAVE_PUBLICA, criarPasse, DURACAO_MS, lerPasse } from "./passe.js";

const DIA = 24 * 60 * 60_000;
const par = () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  return { privada: privateKey, publica: publicKey.export({ type: "spki", format: "der" }).toString("base64") };
};
const { privada, publica } = par();
const CHAVE = `fcd_${"a".repeat(43)}`;
const T0 = Date.parse("2026-12-24T12:00:00Z");
const emitir = (em: number, mais: object = {}, com: KeyObject = privada) => {
  const corpo = Buffer.from(JSON.stringify({ versao: 1, aparelho: createHash("sha256").update(CHAVE).digest("hex"), emitidoEm: em, validoAte: em + DURACAO_MS, ...mais })).toString("base64url");
  return `${corpo}.${sign(null, Buffer.from(corpo), com).toString("base64url")}`;
};
function montar(cofre = cofreFalso(), agora = T0) {
  const r = { agora, corrido: 0 };
  return { r, cofre, passe: criarPasse({ cofre, chave: () => CHAVE, publica, agora: () => r.agora, corrido: () => r.corrido }) };
}

test("só vale passe assinado pelo portal, deste aparelho, inteiro e de no máximo 14 dias", () => {
  assert.ok(lerPasse(emitir(T0), CHAVE, publica));
  const [corpo, assinatura] = emitir(T0).split(".");
  const outroCorpo = Buffer.from(Buffer.from(corpo, "base64url").toString().replace(String(T0 + DURACAO_MS), String(T0 + 99 * DURACAO_MS))).toString("base64url");
  for (const ruim of [emitir(T0, {}, par().privada), `${outroCorpo}.${assinatura}`, corpo, `${corpo}.`, "", "x.y", undefined, {}, emitir(T0, { validoAte: T0 + 15 * DIA }), emitir(T0, { extra: 1 }), "a".repeat(2000)]) assert.equal(lerPasse(ruim, CHAVE, publica), undefined);
  assert.equal(lerPasse(emitir(T0), `fcd_${"b".repeat(43)}`, publica), undefined);
  assert.equal(lerPasse(emitir(T0), CHAVE), undefined, "a chave de produção não aceita passe de teste");
  assert.equal(Buffer.from(CHAVE_PUBLICA, "base64").length, 44);
});

test("vale 14 dias sem internet, sobrevive a fechar o app e renova depois de um dia", () => {
  const { r, cofre, passe } = montar();
  assert.deepEqual([passe.valeAte(), passe.precisaRenovar()], [undefined, true]);
  assert.equal(passe.receber(emitir(T0), new Date(T0).toISOString()), true);
  assert.equal(passe.precisaRenovar(), false);
  r.agora += 2 * DIA;
  assert.equal(passe.precisaRenovar(), true);
  const depois = montar(cofre, T0 + 13 * DIA);
  assert.equal(depois.passe.valeAte(), T0 + DURACAO_MS);
  depois.r.agora = T0 + 14 * DIA;
  assert.equal(depois.passe.valeAte(), undefined);
});

test("atrasar o relógio não estica o passe, com o app aberto ou fechado", () => {
  const { r, cofre, passe } = montar();
  passe.receber(emitir(T0), new Date(T0).toISOString());
  // Aberto: o relógio do Windows volta, mas o tempo do app continua.
  r.agora = T0 - 100 * DIA;
  r.corrido += 13 * DIA;
  assert.ok(passe.valeAte());
  passe.anotarHora();
  // Fechado e aberto de novo com o relógio ainda atrasado: vale o maior horário já visto.
  const outra = montar(cofre, T0 - 100 * DIA);
  assert.ok(outra.passe.valeAte());
  outra.r.corrido += 1.5 * DIA;
  assert.equal(outra.passe.valeAte(), undefined);
  // Relógio adiantado por engano e depois certo: a hora do portal conserta.
  outra.r.agora = T0 + 900 * DIA;
  assert.equal(outra.passe.valeAte(), undefined);
  outra.r.agora = T0 + 15 * DIA;
  assert.equal(outra.passe.receber(emitir(T0 + 15 * DIA), new Date(T0 + 15 * DIA).toISOString()), true);
  assert.equal(outra.passe.valeAte(), T0 + 29 * DIA);
});

test("passe velho repetido pelo portal, sem hora ou com cofre ilegível não entra", () => {
  const { passe, cofre } = montar();
  assert.equal(passe.receber(emitir(T0 - 20 * DIA), new Date(T0).toISOString()), false);
  for (const hora of [undefined, "ontem", 5]) assert.equal(passe.receber(emitir(T0), hora), false);
  cofre.dados.set("passe", "{lixo");
  assert.equal(montar(cofre).passe.valeAte(), undefined);
});
