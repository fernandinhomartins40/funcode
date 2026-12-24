// Rotas locais da ligação com o portal. Passam pela mesma guarda de Host e Origin das outras; a chave nunca sai por aqui.
import type { Express } from "express";
import type { ProjetoSessoes } from "../sessoes.js";
import type { Aparelho } from "./aparelho.js";
import { nomeParaNuvem } from "./para-nuvem.js";

export function registrarPortal(app: Express, a: Aparelho, sessoes: Map<string, ProjetoSessoes>): void {
  app.get("/api/portal", (_req, res) => void res.json(a.estado()));
  app.post("/api/portal/conectar", async (req, res) => {
    await a.conectar(req.body?.nomePc);
    res.json(a.estado());
  });
  app.post("/api/portal/cancelar", (_req, res) => {
    a.cancelar();
    res.json(a.estado());
  });
  app.post("/api/portal/desconectar", async (_req, res) => {
    await a.sair();
    res.json(a.estado());
  });
  app.post("/api/portal/tentar", (_req, res) => {
    a.tentarAgora();
    res.json(a.estado());
  });
  app.post("/api/portal/missao", (_req, res) => {
    a.responderMissao();
    res.json(a.estado());
  });
  // Para o motor de missões (E1): { projetoId, missao: { id, versao, passo }, comGuia }.
  app.post("/api/portal/passo", (req, res) => {
    const { projetoId, missao, comGuia } = req.body ?? {};
    const p = typeof projetoId === "string" ? sessoes.get(projetoId) : undefined;
    if (!p) return void res.status(404).json({ erro: "Projeto não encontrado." });
    if (!a.passoFeito({ projeto: nomeParaNuvem(p.projeto.nome), missao, comGuia, feitoEm: new Date().toISOString() })) return void res.status(400).json({ erro: "Passo inválido." });
    res.json({ ok: true });
  });
}
