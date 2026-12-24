// Rotas locais das missões. Passam pela mesma guarda de Host e Origin das outras.
import type express from "express";
import { rmdirSync } from "node:fs";
import { anotarCriada } from "../aluno.js";
import { ErroGestao, type Gestao } from "../gestao.js";
import { contaDoAluno, prepararProjeto, raizDosProjetos } from "../inicio.js";
import { nomeParaNuvem } from "../portal/para-nuvem.js";
import type { PerfilResumo, ProjetoResumo } from "../tipos.js";
import { arquivosCompletos, copiarModelo } from "./modelos.js";
import { ErroMissao, type Motor } from "./motor.js";
import { criarPastaNova } from "./pastas.js";

export interface DepsRotasDeMissao {
  motor: Motor;
  gestao: Pick<Gestao, "criarProjeto">;
  perfis(): PerfilResumo[];
  sessoes: Map<string, { projeto: { id: string; nome: string; pasta: string }; resumo(): ProjetoResumo }>;
  /** O estado mudou fora de um projeto (o guia ligou ou desligou). */
  avisar(): void;
  /** Uma missão começou num projeto que já existia. */
  comecou?(projetoId: string): Promise<void>;
}
const ONDE = ["projeto", "painel", "codigo", "historico"] as const;

export function registrarMissoes(app: express.Express, d: DepsRotasDeMissao): void {
  const { motor } = d;
  const responder =
    (acao: (corpo: Record<string, unknown>) => unknown) =>
    async (req: express.Request, res: express.Response) => {
      try {
        res.json((await acao(req.body ?? {})) ?? { ok: true });
      } catch (e) {
        if (e instanceof ErroMissao) return void res.status(400).json({ erro: e.message });
        if (e instanceof ErroGestao) return void res.status(e.status).json({ erro: e.message });
        console.error(`[missões] ${(e as Error).message}`);
        res.status(500).json({ erro: "Não deu para guardar o progresso. Confira se há espaço no disco e tente de novo." });
      }
    };
  const projeto = (id: unknown): string => {
    if (typeof id !== "string" || !d.sessoes.has(id)) throw new ErroGestao(404, "Projeto não encontrado.");
    return id;
  };

  /** O portal conhece o projeto pelo nome: dois iguais misturariam os passos. */
  function nomeLivre(pedido: unknown): string {
    const nome = typeof pedido === "string" ? pedido.trim() : "";
    if (!nome || nome.length > 60) throw new ErroGestao(400, "Dê um nome ao projeto, com até 60 letras.");
    const usados = new Set([...d.sessoes.values()].map((s) => nomeParaNuvem(s.projeto.nome).toLowerCase()));
    for (let n = 1; ; n++) {
      const tentativa = n === 1 ? nome : `${nome.slice(0, 55)} ${n}`;
      if (!usados.has(nomeParaNuvem(tentativa).toLowerCase())) return tentativa;
    }
  }

  /** Pasta nova, com o que `encher` puser nela, entrando no painel. Se algo falha, nada do aluno é apagado. */
  async function projetoNovo(nomePedido: unknown, provedor: unknown, encher: (pasta: string) => Promise<void>): Promise<string> {
    const nome = nomeLivre(nomePedido);
    const conta = contaDoAluno(d.perfis(), provedor);
    const pasta = criarPastaNova(raizDosProjetos(), nome);
    let id: string;
    try {
      anotarCriada(pasta);
      await encher(pasta);
      id = d.gestao.criarProjeto({ nome, pasta, perfil: conta.id }).id;
    } catch (e) {
      motor.desistir(pasta);
      try {
        rmdirSync(pasta); // só apaga se estiver vazia
      } catch {
        // ficou com arquivos: não se apaga nada do aluno
      }
      throw e;
    }
    // Sem o Git a missão começa igual: a tela de início já avisa que ele falta.
    await prepararProjeto(pasta).catch((e: Error) => console.error(`[git] ${e.message}`));
    return id;
  }

  async function criar(missaoId: string, nomePedido: unknown, provedor: unknown): Promise<string> {
    const m = motor.catalogo.achar(missaoId);
    if (!m) throw new ErroMissao("Este Codey ainda não tem esta missão. Atualize o app e tente de novo.");
    if (!motor.disponivel(m.id)) throw new ErroMissao("O projeto desta missão ainda não está pronto neste Codey.");
    const id = await projetoNovo(nomePedido, provedor, async (pasta) => {
      copiarModelo(m.modelo, pasta);
      await motor.preparar(pasta, m.id);
    });
    await motor.abrirEm(id, m.id);
    return id;
  }

  app.get("/api/missoes", (_req, res) => void res.json({ semanas: motor.catalogo.semanas, estado: motor.estado() }));
  // Dois cliques não criam dois projetos: uma criação por vez.
  let criando: Promise<unknown> = Promise.resolve();
  app.post(
    "/api/missoes/comecar",
    responder(async ({ missao, projetoId, nome, provedor }) => {
      if (projetoId !== undefined) {
        await motor.abrirEm(projeto(projetoId), String(missao));
        void d.comecou?.(projetoId as string).catch((e: Error) => console.error(`[missões] links do projeto: ${e.message}`));
        return { projetoId };
      }
      const vez = criando.catch(() => undefined).then(() => criar(String(missao), nome, provedor));
      criando = vez;
      return { projetoId: await vez };
    }),
  );
  // Projeto a partir de um modelo, sem missão.
  app.post(
    "/api/modelos/comecar",
    responder(async ({ modelo, nome, provedor }) => {
      const arquivos = arquivosCompletos(modelo);
      if (!arquivos) throw new ErroGestao(400, "Este Codey não tem esse modelo.");
      const vez = criando.catch(() => undefined).then(() => projetoNovo(nome, provedor, async (pasta) => copiarModelo(modelo as "pagina", pasta, arquivos)));
      criando = vez;
      return { projetoId: await vez };
    }),
  );
  app.post(
    "/api/missoes/abriu",
    responder(({ projetoId, onde }) => {
      const lugar = ONDE.find((x) => x === onde);
      if (!lugar) throw new ErroGestao(400, "Lugar desconhecido.");
      motor.sinal(projeto(projetoId), { tipo: "abriu", onde: lugar });
    }),
  );
  app.post(
    "/api/missoes/marcou",
    responder(({ projetoId, missao, passo }) => {
      if (!Number.isInteger(passo)) throw new ErroGestao(400, "Passo inválido.");
      motor.marcar(projeto(projetoId), String(missao), passo as number);
    }),
  );
  app.post(
    "/api/missoes/guia",
    responder(({ ligado }) => {
      if (typeof ligado !== "boolean") throw new ErroGestao(400, "Diga se o guia fica ligado.");
      motor.guia(ligado);
      d.avisar();
    }),
  );
}
