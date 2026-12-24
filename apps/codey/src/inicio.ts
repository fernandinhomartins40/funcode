// Rotas do primeiro uso: o que falta neste computador (conta da IA, Git, pasta) e o primeiro projeto.
import type express from "express";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { anotarCriada, avaliarPasta, foiCriada, lerAluno, pastaSugerida, salvarAluno } from "./aluno.js";
import { nomeDePasta } from "./ensino/pastas.js";
import { ErroGestao, type Gestao } from "./gestao.js";
import { conferirGit, pastaVazia, prepararRepositorio } from "./git.js";
import { contaPadrao } from "./jarvis/fluxos.js";
import type { LoginIa } from "./login-ia.js";
import { NOME_PROVEDOR, PROVEDORES } from "./motores/contrato.js";
import type { Inicio, PerfilResumo, ProjetoResumo } from "./tipos.js";

export interface DepsInicio {
  gestao: Pick<Gestao, "criarProjeto">;
  perfis(): PerfilResumo[];
  sessoes: Map<string, { projeto: { id: string; pasta: string }; resumo(): ProjetoResumo }>;
  loginIa: Pick<LoginIa, "atual" | "enviarCodigo">;
}

/** Repositório do projeto: vira um se o Codey criou a pasta, e ganha nome e e-mail se o Git do aluno não os tem. */
export async function prepararProjeto(pasta: string): Promise<void> {
  const a = lerAluno();
  await prepararRepositorio(pasta, { nome: a.nome, email: a.email }, foiCriada(pasta));
}

/** A pasta onde moram os projetos do aluno, criada se faltar. */
export function raizDosProjetos(): string {
  const raiz = avaliarPasta(lerAluno().pasta ?? pastaSugerida(), true);
  if (!raiz.ok) throw new ErroGestao(400, raiz.erro!);
  salvarAluno({ pasta: raiz.caminho });
  return raiz.caminho;
}
/** A conta do aluno na IA que ele escolheu para o projeto. */
export function contaDoAluno(perfis: PerfilResumo[], pedido: unknown): PerfilResumo {
  const provedor = PROVEDORES.find((p) => p === pedido);
  const conta = provedor && contaPadrao(perfis, provedor);
  if (!conta) throw new ErroGestao(400, provedor ? `Entre na sua conta do ${NOME_PROVEDOR[provedor]} antes.` : "Escolha a IA do projeto.");
  return conta;
}

export async function situacao(projetos: number): Promise<Inicio> {
  const a = lerAluno();
  const git = await conferirGit();
  const doGit = !!(git.global.nome && git.global.email);
  const doCodey = !!(a.nome && a.email);
  return {
    // Quem já tinha projeto antes das boas-vindas existirem não as vê.
    concluidas: a.concluidas ?? projetos > 0,
    passo: a.passo ?? 0,
    gitAdiado: !!a.gitAdiado,
    git: {
      instalado: git.instalado,
      versao: git.versao,
      identidade: doGit ? "git" : doCodey ? "codey" : "falta",
      nome: doGit ? git.global.nome : (a.nome ?? git.global.nome),
      email: doGit ? git.global.email : (a.email ?? git.global.email),
    },
    pasta: { ...avaliarPasta(a.pasta ?? pastaSugerida()), escolhida: !!a.pasta },
  };
}

export function registrarInicio(app: express.Express, d: DepsInicio): void {
  const responder =
    (acao: (req: express.Request) => unknown) =>
    async (req: express.Request, res: express.Response) => {
      try {
        res.json((await acao(req)) ?? { ok: true });
      } catch (e) {
        if (e instanceof ErroGestao) return void res.status(e.status).json({ erro: e.message });
        console.error(`[inicio] ${(e as Error).message}`);
        res.status(500).json({ erro: "Não deu certo. Tente de novo." });
      }
    };
  const agora = () => situacao(d.sessoes.size);
  const prepararTodos = () => Promise.all([...d.sessoes.values()].map((s) => prepararProjeto(s.projeto.pasta)));

  app.get("/api/inicio", responder(agora));
  app.post(
    "/api/inicio",
    responder(async (req) => {
      const { passo, concluidas, gitAdiado, nome, email } = req.body ?? {};
      if (email !== undefined && (typeof email !== "string" || !/^[^\s@]+@[^\s@]+$/.test(email.trim()))) throw new ErroGestao(400, "Este e-mail não parece certo.");
      salvarAluno({ passo, concluidas, gitAdiado, nome, email });
      if (nome !== undefined || email !== undefined) await prepararTodos();
      return agora();
    }),
  );
  // "Conferir de novo": o Git pode ter sido instalado agora.
  app.post("/api/inicio/git", responder(async () => (await prepararTodos(), agora())));
  // So avalia (a tela mostra os avisos antes de o aluno confirmar); usar: cria a pasta e guarda a escolha.
  app.post(
    "/api/inicio/pasta",
    responder((req) => {
      const usar = req.body?.usar === true;
      const r = avaliarPasta(req.body?.caminho, usar);
      if (usar) {
        if (!r.ok) throw new ErroGestao(400, r.erro!);
        salvarAluno({ pasta: r.caminho });
      }
      return r;
    }),
  );
  app.post(
    "/api/inicio/projeto",
    responder(async (req) => {
      const nome = typeof req.body?.nome === "string" ? req.body.nome.trim() : "";
      if (!nome || nome.length > 60) throw new ErroGestao(400, "Dê um nome ao projeto, com até 60 letras.");
      const conta = contaDoAluno(d.perfis(), req.body?.provedor);
      const pasta = join(raizDosProjetos(), nomeDePasta(nome));
      // Repetido (o app fechou no meio): a mesma pasta já no painel é o mesmo projeto.
      const ja = [...d.sessoes.values()].find((s) => s.projeto.pasta.toLowerCase() === pasta.toLowerCase());
      if (ja) return ja.resumo();
      if (!existsSync(pasta)) {
        mkdirSync(pasta);
        anotarCriada(pasta);
      } else if (pastaVazia(pasta)) anotarCriada(pasta);
      const projeto = d.gestao.criarProjeto({ nome, pasta, perfil: conta.id });
      await prepararProjeto(pasta);
      return projeto;
    }),
  );

  app.get("/api/login", (_req, res) => void res.json({ login: d.loginIa.atual() ?? null }));
  app.post("/api/login/codigo", (req, res) => {
    if (typeof req.body?.codigo !== "string" || !d.loginIa.enviarCodigo(req.body.codigo)) {
      return void res.status(400).json({ erro: "Cole o código inteiro, como a página mostrou." });
    }
    res.json({ ok: true });
  });
}
