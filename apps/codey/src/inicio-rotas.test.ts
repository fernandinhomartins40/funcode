// As rotas do primeiro uso, do começo até o primeiro projeto, com servidor local e gestão de verdade.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import type { Perfil } from "./config.js";

const DADOS = mkdtempSync(join(tmpdir(), "inicio-rotas-"));
process.env.CODEY_DADOS = DADOS;
writeFileSync(join(DADOS, "gitconfig-global"), "");
process.env.GIT_CONFIG_GLOBAL = join(DADOS, "gitconfig-global");
process.env.GIT_CONFIG_NOSYSTEM = "1";
const { criarGestao } = await import("./gestao.js");
const { ProjetoSessoes } = await import("./sessoes.js");
const { registrarInicio } = await import("./inicio.js");

test("do primeiro uso ao primeiro projeto, podendo repetir sem duplicar", async () => {
  const perfis: Perfil[] = [{ id: "c", nome: "Pessoal", pasta: DADOS, provedor: "claude" }];
  const sessoes = new Map<string, InstanceType<typeof ProjetoSessoes>>();
  let logada = false;
  const resumo = () => perfis.map((p) => ({ ...p, logado: logada }));
  const motor = { provedor: "claude", executarTurno: async () => ({ ok: true }), arquivoLogin: () => undefined, comandoLogin: () => ({ exe: "x", args: [], env: {} }), pastaPadrao: () => DADOS } as never;
  const gestao = criarGestao({
    perfis, sessoes, motor: () => motor, logado: () => logada, resumoPerfis: resumo, transmitir: () => {}, reavaliar: () => {},
    abrirSessao: (p) => {
      const s = new ProjetoSessoes(p, { perfil: (id) => perfis.find((x) => x.id === id), motor: () => motor });
      sessoes.set(p.id, s);
      return s;
    },
  });
  const app = express();
  app.use(express.json());
  registrarInicio(app, { gestao, perfis: resumo, sessoes, loginIa: { atual: () => undefined, enviarCodigo: () => false } });
  const servidor = app.listen(0, "127.0.0.1");
  await new Promise((r) => servidor.once("listening", r));
  const base = `http://127.0.0.1:${(servidor.address() as { port: number }).port}/api`;
  const api = async (rota: string, corpo?: unknown) => {
    const r = await fetch(base + rota, corpo === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });
    return { status: r.status, j: (await r.json()) as any };
  };
  try {
    const i = (await api("/inicio")).j;
    assert.deepEqual([i.concluidas, i.passo, i.git.identidade, i.pasta.escolhida], [false, 0, "falta", false]);
    assert.equal((await api("/inicio", { email: "errado" })).status, 400);
    assert.equal((await api("/inicio", { passo: 2, nome: "Ana", email: "ana@exemplo.com" })).j.git.identidade, "codey");

    const raiz = join(DADOS, "ProjetosCodey");
    assert.equal((await api("/inicio/pasta", { caminho: raiz })).j.ok, true);
    assert.equal(existsSync(raiz), false);
    await api("/inicio/pasta", { caminho: raiz, usar: true });
    assert.equal((await api("/inicio")).j.pasta.escolhida, true);

    const sem = await api("/inicio/projeto", { nome: "Minha página", provedor: "claude" });
    assert.deepEqual([sem.status, /Entre na sua conta do Claude/.test(sem.j.erro)], [400, true]);
    logada = true;
    const p = await api("/inicio/projeto", { nome: "Minha página", provedor: "claude" });
    assert.deepEqual([p.status, p.j.id, p.j.pasta], [200, "minha-pagina", join(raiz, "minha-pagina")]);
    assert.equal(existsSync(join(raiz, "minha-pagina", ".git")), true);
    assert.equal((await api("/inicio/projeto", { nome: "Minha página", provedor: "claude" })).j.id, "minha-pagina");
    assert.equal(sessoes.size, 1);
    assert.equal((await api("/inicio")).j.concluidas, true); // já tem projeto
    assert.equal((await api("/login/codigo", { codigo: "x" })).status, 400);
  } finally {
    servidor.close();
  }
});
