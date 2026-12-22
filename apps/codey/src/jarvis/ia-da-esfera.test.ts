import { test } from "node:test";
import assert from "node:assert/strict";
import type { PerfilResumo, Provedor } from "../tipos.js";
import { comoEntrar, CONTA_SAIU, quemConversa } from "./ia-da-esfera.js";

const conta = (id: string, provedor: Provedor, logado: boolean | null): PerfilResumo => ({ id, nome: id, provedor, pasta: id, logado });
const sabe = (p: Provedor) => p !== "antigravity";

test("sem conta ou sem login: explica como entrar, com o que a tela tem", () => {
  assert.deepEqual(quemConversa([], undefined, sabe), { aviso: comoEntrar(false) });
  assert.deepEqual(quemConversa([conta("a", "claude", false), conta("g", "antigravity", null)], undefined, sabe), { aviso: comoEntrar(true) });
});

test("uma conta pronta serve; com várias, quem escolhe é o aluno", () => {
  const a = conta("a", "claude", true), b = conta("b", "codex", true);
  assert.deepEqual(quemConversa([a, conta("c", "codex", false)], undefined, sabe), { conta: a });
  assert.deepEqual(quemConversa([a, b], undefined, sabe), { escolher: [a, b] });
});

test("a conta escolhida nunca vira outra: sem login ou fora do app, explica", () => {
  const a = conta("a", "claude", false), b = conta("b", "codex", true);
  assert.deepEqual(quemConversa([a, b], "b", sabe), { conta: b });
  const sem = quemConversa([a, b], "a", sabe);
  assert.ok("aviso" in sem && /conta Claude a está sem login/.test(sem.aviso));
  assert.deepEqual(quemConversa([b], "a", sabe), { aviso: CONTA_SAIU });
  assert.deepEqual(quemConversa([conta("g", "antigravity", true), b], "g", sabe), { aviso: CONTA_SAIU });
});
