// Rotas locais dos exercícios. Passam pela mesma guarda de Host e Origin das outras. Funcionam sem internet e sem conta.
import type express from "express";
import type { Exercicio, RespostaDeExercicio } from "../contratos/index.js";
import { publico, responder } from "./exercicios.js";
import type { EstadoExercicios } from "./tipos.js";

export interface DepsRotasDeExercicio {
  semanas: { numero: number; titulo: string; exercicios: Exercicio[] }[];
  /** O acerto e a fila do portal, por conta (src/portal/aparelho.ts). */
  conta: {
    resolvidos(): Set<string>;
    acertou(id: string, versao: number, resposta: RespostaDeExercicio): void;
    puxar(): Promise<void>;
  };
}

export function registrarExercicios(app: express.Express, d: DepsRotasDeExercicio): void {
  const estado = (): EstadoExercicios => {
    const feitos = d.conta.resolvidos();
    return {
      semanas: d.semanas.map((s) => ({ numero: s.numero, titulo: s.titulo, exercicios: s.exercicios.map((e) => publico(e, feitos.has(`${e.id}@${e.versao}`))) })),
    };
  };
  app.get("/api/exercicios", (_req, res) => void res.json(estado()));
  app.post("/api/exercicios/atualizar", async (_req, res) => {
    await d.conta.puxar();
    res.json(estado());
  });
  app.post("/api/exercicios/responder", (req, res) => {
    const { id, versao, resposta } = req.body ?? {};
    const e = d.semanas.flatMap((s) => s.exercicios).find((x) => x.id === id);
    if (!e) return void res.status(404).json({ erro: "Este Codey não tem este exercício." });
    if (e.versao !== versao) return void res.status(409).json({ erro: "Este exercício mudou. Saia da tela e abra de novo." });
    const r = responder(e, resposta);
    if (!r) return void res.status(400).json({ erro: "Escolha uma resposta." });
    if (r.acertou) {
      try {
        d.conta.acertou(e.id, e.versao, r.resposta);
      } catch (erro) {
        console.error(`[exercícios] ${(erro as Error).message}`);
        return void res.status(500).json({ erro: "Não deu para guardar o acerto. Confira se há espaço no disco e tente de novo." });
      }
      return void res.json({ acertou: true, explicacao: r.explicacao });
    }
    res.json({ acertou: false, dica: r.dica });
  });
}
