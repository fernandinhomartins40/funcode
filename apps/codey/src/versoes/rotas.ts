// Rotas locais das versões e da conta do GitHub. Passam pela mesma guarda de Host e Origin das outras; o token nunca sai
// por aqui, e nada disto existe na lista do que o celular pode pedir.
import type express from "express";
import type { Conta } from "./conta.js";
import { ErroVersao } from "./git-seguro.js";
import type { Github } from "./github.js";
import type { Versoes } from "./versoes.js";

export interface DepsRotas {
  versoes: Versoes;
  github: Github;
  conta: Conta;
  aoSalvar(projetoId: string, portaoVerde: boolean): void;
}

export function registrarVersoes(app: express.Express, { versoes, github, conta, aoSalvar }: DepsRotas): void {
  const rota =
    (acao: (req: express.Request, id: string) => Promise<unknown>) =>
    async (req: express.Request, res: express.Response) => {
      try {
        res.json(await acao(req, String(req.params.id)));
      } catch (e) {
        if (e instanceof ErroVersao) return void res.status(e.status).json({ ...e.dados, erro: e.message });
        console.error(`[versões] ${(e as Error).name}: ${(e as NodeJS.ErrnoException).code ?? "erro inesperado"}`);
        res.status(500).json({ erro: "Algo deu errado com as versões. Tente de novo." });
      }
    };
  const daConta = (acao: () => unknown) => rota(async () => (await acao(), conta.estado()));

  app.get("/api/github", daConta(() => {}));
  app.post("/api/github/entrar", daConta(() => conta.entrar()));
  app.post("/api/github/cancelar", daConta(() => conta.cancelar()));
  app.post("/api/github/sair", daConta(() => conta.sair()));
  app.post("/api/github/conferir", daConta(() => conta.conferir()));

  const base = "/api/projetos/:id/versoes";
  app.get(base, rota((_req, id) => versoes.estado(id)));
  app.get(`${base}/:versao/mudancas`, rota((req, id) => versoes.mudancasDe(id, req.params.versao)));
  app.post(
    `${base}/salvar`,
    rota(async (req, id) => {
      const r = await versoes.salvar(id, { frase: req.body?.frase, marca: req.body?.marca, testar: req.body?.testar });
      aoSalvar(id, r.portaoVerde);
      return r;
    }),
  );
  app.post(`${base}/voltar`, rota((req, id) => versoes.voltar(id, req.body?.versao)));
  app.post(`${base}/trazer`, rota((req, id) => versoes.trazer(id, req.body?.guardado)));
  app.post(`${base}/enviar`, rota((_req, id) => github.enviar(id)));
  app.post(`${base}/conferir`, rota((_req, id) => github.conferir(id)));
  app.post("/api/projetos/:id/github/ligar", rota((req, id) => github.ligar(id, req.body?.endereco, req.body?.trocar === true)));
  app.post("/api/projetos/:id/github/criar", rota((req, id) => github.criar(id, req.body ?? {})));
}
