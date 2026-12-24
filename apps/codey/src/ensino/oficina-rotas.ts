// Rotas locais da Oficina de um projeto: prévia, Painel e Código. Passam pela mesma guarda de Host e Origin das outras.
import type express from "express";
import { ErroAjuste, lerConstantes, MAXIMO_AJUSTES } from "./ajustes.js";
import { arquivoReal, lerTexto, listarArquivos, mudarArquivo, versaoDaPasta } from "./arquivos.js";
import type { criarPainel } from "./painel.js";
import { pastaGrandeDemais } from "./previa.js";
import type { EstadoOficina } from "./tipos.js";

export interface DepsRotasDaOficina {
  pasta(projetoId: string): string | undefined;
  painel: ReturnType<typeof criarPainel>;
  endereco(projetoId: string): string;
  proibidas: string[];
  /** O ajustes.js mudou pela tela: o motor de missões confere na hora. */
  mudou(projetoId: string): void;
}

export function registrarOficina(app: express.Express, d: DepsRotasDaOficina): void {
  const rota =
    (acao: (projetoId: string, pasta: string, req: express.Request) => Promise<unknown>) =>
    async (req: express.Request, res: express.Response) => {
      const id = String(req.params.id);
      const pasta = d.pasta(id);
      if (!pasta) return void res.status(404).json({ erro: "Projeto não encontrado." });
      try {
        res.json((await acao(id, pasta, req)) ?? { ok: true });
      } catch (e) {
        if (e instanceof ErroAjuste) return void res.status(400).json({ erro: e.message });
        console.error(`[oficina] ${(e as Error).message}`);
        res.status(500).json({ erro: "Não deu para mexer no arquivo. Confira se ele está aberto em outro programa ou só para leitura." });
      }
    };

  app.get(
    "/api/projetos/:id/oficina",
    rota(async (id, pasta): Promise<EstadoOficina> => {
      const grande = pastaGrandeDemais(pasta, d.proibidas);
      const temPagina = !grande && !!(await arquivoReal(pasta, "index.html"));
      return {
        ...(grande ? { motivo: "Esta pasta é grande demais para virar uma prévia. Use uma pasta só do projeto." } : { previa: d.endereco(id) }),
        temPagina,
        versao: grande ? "" : await versaoDaPasta(pasta),
        painel: await d.painel.estado(id, pasta),
      };
    }),
  );
  app.post(
    "/api/projetos/:id/painel",
    rota(async (id, pasta, req) => {
      await d.painel.mudar(id, pasta, req.body?.chave, req.body?.valor);
      d.mudou(id);
    }),
  );
  app.post("/api/projetos/:id/painel/dispensar", rota(async (id, _p, req) => d.painel.dispensar(id, String(req.body?.chave))));
  app.get("/api/projetos/:id/arquivos", rota(async (_id, pasta) => ({ arquivos: pastaGrandeDemais(pasta, d.proibidas) ? [] : await listarArquivos(pasta) })));
  app.get(
    "/api/projetos/:id/arquivo",
    rota(async (_id, pasta, req) => {
      const lido = await lerTexto(pasta, String(req.query.caminho ?? ""), MAXIMO_AJUSTES);
      if (!lido) throw new ErroAjuste("Não dá para mostrar este arquivo: ele sumiu, é grande demais ou não está em UTF-8.");
      return lido;
    }),
  );
  // Edição do ajustes.js na tela. Só grava se o arquivo ainda for o que o aluno abriu: nunca por cima de outra edição.
  app.post(
    "/api/projetos/:id/ajustes",
    rota(async (id, pasta, req) => {
      const { texto, marca } = req.body ?? {};
      if (typeof texto !== "string" || texto.length > MAXIMO_AJUSTES) throw new ErroAjuste("Texto grande demais para o ajustes.js.");
      let mudouAntes = false;
      const achou = await mudarArquivo(pasta, "ajustes.js", MAXIMO_AJUSTES, (atual, agora) => {
        if (agora !== marca) return (mudouAntes = true), atual;
        // A tela usa "\n"; o arquivo mantém o jeito dele.
        return atual.includes("\r\n") ? texto.replace(/\r?\n/g, "\r\n") : texto.replace(/\r\n/g, "\n");
      });
      if (!achou) throw new ErroAjuste("Não consegui abrir o ajustes.js.");
      d.mudou(id);
      const depois = lerConstantes(texto);
      return { mudouAntes, ...(!mudouAntes && !depois.ok && { erroNaLinha: depois.linha }) };
    }),
  );
}
