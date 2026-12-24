// Rotas locais de publicar e da conta da Cloudflare. Passam pela mesma guarda de Host e Origin das outras; o acesso nunca
// sai por aqui, e nada disto existe na lista do que o celular pode pedir.
import type express from "express";
import { ErroVersao } from "../versoes/git-seguro.js";
import type { Nuvem } from "./conta.js";
import type { Publicar } from "./publicar.js";

export function registrarPublicar(app: express.Express, { nuvem, publicar }: { nuvem: Nuvem; publicar: Publicar }): void {
  const rota =
    (acao: (req: express.Request, id: string) => unknown) =>
    async (req: express.Request, res: express.Response) => {
      try {
        res.json(await acao(req, String(req.params.id)));
      } catch (e) {
        if (e instanceof ErroVersao) return void res.status(e.status).json({ ...e.dados, erro: e.message });
        console.error(`[publicar] ${(e as Error).name}: ${(e as NodeJS.ErrnoException).code ?? "erro inesperado"}`);
        res.status(500).json({ erro: "Algo deu errado ao publicar. Tente de novo." });
      }
    };
  const daConta = (acao: (req: express.Request) => unknown) => rota(async (req) => (await acao(req), nuvem.estado()));

  app.get("/api/cloudflare", daConta(() => {}));
  app.post("/api/cloudflare/token", daConta((req) => nuvem.colar(req.body?.token)));
  app.post("/api/cloudflare/conta", daConta((req) => nuvem.escolher(req.body?.conta)));
  app.post("/api/cloudflare/site", daConta(() => nuvem.irAoSite()));
  app.post("/api/cloudflare/cancelar", daConta(() => nuvem.cancelar()));
  app.post("/api/cloudflare/sair", daConta(() => nuvem.sair()));

  const base = "/api/projetos/:id/publicar";
  app.get(base, rota((req, id) => publicar.estado(id, req.query.pasta)));
  app.get(`${base}/andamento`, rota((_req, id) => publicar.andamento(id)));
  app.post(base, rota((req, id) => publicar.publicar(id, req.body ?? {})));
  app.post(`${base}/conferir`, rota((_req, id) => publicar.conferir(id)));
  app.post(`${base}/tirar`, rota((req, id) => publicar.tirar(id, req.body?.nome)));

  // O navegador volta para cá depois do login no site da Cloudflare. Fora de /api porque vem de outro site; só vale com
  // o `state` sorteado para esta ida, uma vez. A página não repete nada do que veio no endereço.
  app.get("/cloudflare/volta", async (req, res) => {
    const certo = await nuvem.voltou(req.query).catch(() => false);
    res.set("Cache-Control", "no-store").type("html").send(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Codey</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#161329;color:#f5f3fc;font:18px/1.5 system-ui;text-align:center;padding:24px;box-sizing:border-box}h1{font-size:26px;margin:0 0 8px}p{margin:0;color:#cbc5ea}</style>
<main><h1>${certo ? "Pronto" : "Não deu certo"}</h1><p>${certo ? "Pode fechar esta página e voltar ao Codey." : "Volte ao Codey e tente entrar de novo."}</p></main></html>`);
  });
}
