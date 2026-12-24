// Rotas locais da ligação com o portal. Passam pela mesma guarda de Host e Origin das outras; a chave nunca sai por aqui.
import type { Express } from "express";
import type { ProjetoSessoes } from "../sessoes.js";
import type { Aparelho } from "./aparelho.js";
import type { Resultado } from "./aula.js";
import { nomeParaNuvem } from "./para-nuvem.js";

/** Fora do 2xx a tela mostra o texto como veio: ele diz o que aconteceu de verdade. */
const FALHA: Record<Extract<Resultado, { ok: false }>["motivo"], Record<"convite" | "ajuda", string>> = {
  fechou: { convite: "O professor já fechou esta missão. Nada foi aberto.", ajuda: "O professor já fechou esta missão." },
  "sem-internet": { convite: "Sem internet. O convite continua aqui: tente de novo.", ajuda: "Sem internet. O pedido não saiu deste computador." },
  "nao-deu": { convite: "O portal não respondeu direito. Tente de novo.", ajuda: "O portal não respondeu direito. Tente de novo." },
};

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
  // O convite do professor. Começar só responde 200 com o sim do portal; quem abre a missão é a tela, depois disso.
  app.post("/api/portal/convite", async (req, res) => {
    const { convite, resposta } = req.body ?? {};
    if (typeof convite !== "string") return void res.status(400).json({ erro: "Convite inválido." });
    if (resposta === "comecar") {
      const r = await a.aula.comecar(convite);
      return void (r.ok ? res.json({ ok: true }) : res.status(409).json({ erro: FALHA[r.motivo].convite }));
    }
    if (resposta === "agora-nao") a.aula.recusar(convite);
    else if (resposta === "fechar") a.aula.dispensar(convite);
    else return void res.status(400).json({ erro: "Resposta inválida." });
    res.json({ ok: true });
  });
  app.post("/api/portal/ajuda", async (req, res) => {
    const { pedir, passo } = req.body ?? {};
    if (typeof pedir !== "boolean" || (pedir && !Number.isInteger(passo))) return void res.status(400).json({ erro: "Pedido inválido." });
    const r = pedir ? await a.aula.pedirAjuda(passo) : await a.aula.cancelarAjuda();
    if (r.ok) res.json({ ok: true });
    else res.status(409).json({ erro: FALHA[r.motivo].ajuda });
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
