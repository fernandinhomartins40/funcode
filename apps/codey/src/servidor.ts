import express from "express";
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { WebSocketServer, WebSocket } from "ws";
import {
  DADOS,
  RAIZ,
  carregarPerfis,
  carregarProjetos,
  lerEstadoSalvo,
  lerLinhas,
  salvarEstado,
  salvarLinhas,
  type Perfil,
  type Projeto,
} from "./config.js";
import { ProjetoSessoes, type Sessao, definirComoTrabalha } from "./sessoes.js";
import { lerChave } from "./chaves.js";
import { reavaliarEspera } from "./prioridade.js";
import { rotasDeVoz } from "./voz/rotas.js";
import { montarJarvis } from "./jarvis/montagem.js";
import { criarGestao, registrarGestao } from "./gestao.js";
import { registrarRotas } from "./rotas.js";
import { contaLogada, motorDe } from "./motores/index.js";
import { PROVEDORES, type InfoLimite, type Provedor } from "./motores/contrato.js";
import { perguntar } from "./pergunta.js";
import { contaPadrao } from "./jarvis/fluxos.js";
import { cabecalhosDoPainel, deOutroSite, hostLocal, origemLocal, pedidoLocal } from "./origem.js";
import { criarAparelho } from "./portal/aparelho.js";
import { cofreDoWindows } from "./portal/cofre.js";
import { enderecos } from "./portal/enderecos.js";
import { criarPedir } from "./portal/http.js";
import { registrarPortal } from "./portal/rotas.js";
import { carregarCatalogo } from "./ensino/conteudo.js";
import { criarMotor } from "./ensino/motor.js";
import { registrarMissoes } from "./ensino/rotas.js";
import { registrarExercicios } from "./ensino/exercicios-rotas.js";
import { abrirPrevia } from "./ensino/previa.js";
import { criarPainel } from "./ensino/painel.js";
import { registrarOficina } from "./ensino/oficina-rotas.js";
import { nomeParaNuvem } from "./portal/para-nuvem.js";
import { criarConta } from "./versoes/conta.js";
import { githubApp } from "./versoes/github-app.js";
import { criarGithub } from "./versoes/github.js";
import { registrarVersoes } from "./versoes/rotas.js";
import { criarVersoes } from "./versoes/versoes.js";
import { cloudflareApp } from "./publicar/cloudflare-app.js";
import { criarNuvem } from "./publicar/conta.js";
import { criarPublicar } from "./publicar/publicar.js";
import { registrarPublicar } from "./publicar/rotas.js";
import { enderecoDoRepositorio } from "./contratos/index.js";
import { foiCriada } from "./aluno.js";
import { registrarMcp } from "./mcp.js";
import { gerarMidia } from "./midia.js";
import { criarCoordenador, type Pensar } from "./coordenador.js";
import { apresentacao, criarMemoria } from "./memoria.js";
import { criarListaDeModelos, lerIas, salvarIas } from "./ias.js";
import { criarIdentidades } from "./identidade.js";
import { criarLoginIa } from "./login-ia.js";
import { prepararProjeto, registrarInicio } from "./inicio.js";
import { nomeSugerido, procurarContas } from "./contas-locais.js";
import type { ContaEncontrada } from "./contas-locais.js";
import type { EntradaLinha, EstadoCompleto, EventoWs, MotivoAtencao, PerfilResumo } from "./tipos.js";

const PORTA = Number(process.env.CODEY_PORTA ?? 4780);
const DEV = process.argv.includes("--dev");

// Um erro numa sessão nunca derruba o processo.
process.on("unhandledRejection", (erro) => console.error("Erro não tratado:", erro));
process.on("uncaughtException", (erro) => console.error("Exceção não tratada:", erro));

const perfis = carregarPerfis(); // pode estar vazio no primeiro uso: as contas são criadas pela tela
const estadoSalvo = lerEstadoSalvo();
const linhas = lerLinhas(); // data/linha-do-tempo.json, projeto -> linha do tempo
const sessoes = new Map<string, ProjetoSessoes>(); // um por projeto, com os agentes dentro
const usoPorPerfil = new Map<string, number>();
const cancelarRenovacao = new Map<string, () => void>();
const liberados = new Set<string>(); // RF-17: "Rodar mesmo assim", por agente ("<projeto>:<provedor>")

let ias = lerIas();
definirComoTrabalha((p) => ({ ...ias.ias[p], semPedir: ias.semPedir }));

const reavaliar = () => reavaliarEspera([...sessoes.values()].flatMap((p) => p.agentes), usoPorPerfil, liberados);

/** estado.json por (projeto, provedor). */
function persistir(s: Sessao): void {
  estadoSalvo[s.projeto.id] = { ...estadoSalvo[s.projeto.id], [s.provedor]: s.estadoSalvo() };
  salvarEstado(estadoSalvo);
}

const logado = (p: Perfil) => contaLogada(p.provedor, p);
// E-mail e plano de cada conta, em memória: ao abrir, ao terminar um login e a cada 5 min.
const identidades = criarIdentidades({
  buscar: async (p) => motorDe(p.provedor)?.identidade?.(p),
  logado,
  aoMudar: () => transmitir({ tipo: "perfis", perfis: resumoPerfis() }),
});

function abrirSessao(projeto: Projeto): ProjetoSessoes {
  const sessao = new ProjetoSessoes(projeto, {
    perfil: (id) => perfis.find((p) => p.id === id),
    motor: motorDe,
    salvo: (provedor) => estadoSalvo[projeto.id]?.[provedor],
    linha: linhas[projeto.id],
    livre: () => versoes.livre(projeto.id),
  });
  for (const a of sessao.agentes) a.temChave = lerChave(projeto.id, a.provedor) !== undefined;
  sessao.on("agente", (a: Sessao) => (a.temChave = lerChave(projeto.id, a.provedor) !== undefined));
  // Uma ação dispara vários "mudou" no mesmo ciclo (log + status): manda um resumo só, com o estado final.
  let agendado = false;
  sessao.on("mudou", () => {
    aparelho.projetoMudou(projeto.id);
    if (agendado) return;
    agendado = true;
    setImmediate(() => {
      agendado = false;
      transmitir({ tipo: "projeto", projeto: sessao.resumo() });
    });
  });
  sessao.on("persistir", (a: Sessao) => persistir(a));
  // Linha do tempo: como o "mudou", junta as entradas do mesmo ciclo num evento e numa gravação.
  let novas: EntradaLinha[] = [];
  sessao.on("linha", (e: EntradaLinha) => {
    aparelho.linha(projeto.id, e);
    if (novas.push(e) > 1) return;
    setImmediate(() => {
      transmitir({ tipo: "linha", projetoId: projeto.id, novas });
      novas = [];
      linhas[projeto.id] = sessao.linha;
      salvarLinhas(linhas);
    });
  });
  sessao.on("parcial", (agente: Provedor, texto: string) => transmitir({ tipo: "parcial", projetoId: projeto.id, agente, texto }));
  sessao.on("atencao", (motivo: MotivoAtencao, texto: string, provedor?: Provedor) => {
    if (motivo === "pronto") memoria.aoTerminar(projeto.id);
    transmitir({ tipo: "atencao", projetoId: projeto.id, motivo, texto, ...(provedor && { provedor }) });
  });
  // O uso nunca decide a conta de um projeto: só exibe e segura a fila na mesma conta (RF-17).
  sessao.on("uso", registrarUso);
  sessoes.set(projeto.id, sessao);
  comProgresso("achar o progresso do projeto", () => motor.entrou(projeto));
  void versoes.arrumar(projeto.id).then(() => prepararProjeto(projeto.pasta)).catch((e: Error) => console.error(`[git] ${e.message}`));
  return sessao;
}

/** Uso da conta visto num turno: de um projeto, da conversa da esfera ou do plano. */
function registrarUso(perfilId: string, percentual: number, renovaEm?: number): void {
  usoPorPerfil.set(perfilId, percentual);
  cancelarRenovacao.get(perfilId)?.();
  cancelarRenovacao.delete(perfilId);
  if (renovaEm && renovaEm > Date.now()) {
    // Sem turnos rodando ninguém traz um evento novo; na renovação o uso volta a "sem dado" e a espera acaba.
    const t = setTimeout(() => {
      cancelarRenovacao.delete(perfilId);
      usoPorPerfil.delete(perfilId);
      transmitir({ tipo: "perfis", perfis: resumoPerfis() });
      reavaliar();
    }, Math.min(renovaEm - Date.now() + 5_000, 2 ** 31 - 1));
    cancelarRenovacao.set(perfilId, () => clearTimeout(t));
  }
  transmitir({ tipo: "perfis", perfis: resumoPerfis() });
  reavaliar();
}
const aoLimite = (conta: string, info: InfoLimite) => {
  const uso = info.usoPercentual ?? (info.recusado ? 100 : undefined);
  if (uso !== undefined) registrarUso(conta, uso, info.renovaEm);
};

// Ligação com o portal: pareamento, tela remota e progresso (docs/PONTE.md). Só conhece a lista fechada dos contratos.
const nuvem = enderecos();
const cofre = cofreDoWindows();
const aparelho = criarAparelho({
  ponte: nuvem.ponte,
  pedir: criarPedir(nuvem.portal),
  cofre,
  pasta: join(DADOS, "data"),
  sessoes,
  cancelarPlano: (id) => void coordenador.cancelar(id),
  missoes: { titulo: (id, versao) => motor.catalogo.achar(id, versao)?.titulo, lugar: (id) => motor.lugar(id) },
  aoMudar: (portal) => transmitir({ tipo: "portal", portal }),
  aoResolver: () => transmitir({ tipo: "exercicios" }),
  ...(nuvem.deTeste && { publica: process.env.CODEY_TESTE_PASSE }),
});

// Missões: conteúdo do instalador, progresso em data/missoes.json, passos pela mesma fila do portal.
const motor = criarMotor({
  catalogo: carregarCatalogo(),
  arquivo: join(DADOS, "data", "missoes.json"),
  projeto: (id) => sessoes.get(id)?.projeto,
  passoFeito: (p) => aparelho.passoFeito({ ...p, projeto: nomeParaNuvem(p.projeto) }),
  aoMudar: (id) => {
    avisarMissoes();
    if (id) aparelho.projetoMudou(id);
  },
});
// Versões e GitHub (src/versoes): salvar, histórico e voltar funcionam sem internet nem conta; o envio usa a conta do aluno.
const versoes = criarVersoes({
  projeto: (id) => sessoes.get(id)?.projeto,
  ocupado: (id) => !!sessoes.get(id)?.ocupado,
  proibidas: [DADOS],
  preparar: prepararProjeto,
  daCasa: foiCriada,
});
const appDoGithub = githubApp();
const contaDoGithub = criarConta({ app: appDoGithub, cofre });
const github = criarGithub({
  app: appDoGithub,
  conta: contaDoGithub,
  versoes,
  aoEnviar: (id, commits) => {
    // Cada versão feita na missão fecha o passo dela, mesmo enviadas juntas; a do topo conta sempre, como no push da IA.
    const desde = motor.comecouEm(id);
    if (desde !== undefined) for (const [i, c] of commits.entries()) if (i === commits.length - 1 || c.quando >= desde - 1000) motor.sinal(id, { tipo: "salvou-github", commit: c.id });
  },
  // O portal só conhece projeto que tem missão.
  aoLigar: (id, r) => comNomeNoPortal(id, (nome) => aparelho.repositorio(nome, enderecoDoRepositorio(r))),
});
/** O portal só conhece projeto que tem missão. */
function comNomeNoPortal(id: string, f: (nome: string) => void): void {
  const p = sessoes.get(id)?.projeto;
  if (p && motor.estado().andamentos.some((a) => a.projetoId === id)) f(nomeParaNuvem(p.nome));
}
// Publicar (src/publicar): o site do projeto no Cloudflare Pages, na conta do aluno.
const appDaCloudflare = cloudflareApp(PORTA);
const contaDaNuvem = criarNuvem({ app: appDaCloudflare, cofre });
const publicar = criarPublicar({
  app: appDaCloudflare,
  nuvem: contaDaNuvem,
  versoes,
  arquivo: join(DADOS, "data", "publicacoes.json"),
  aoPublicar: (id, endereco) => {
    motor.sinal(id, { tipo: "publicou" });
    comNomeNoPortal(id, (nome) => aparelho.publicado(nome, endereco));
  },
  aoTirar: (id) => comNomeNoPortal(id, (nome) => aparelho.publicado(nome, null)),
});
/** O projeto já tinha repositório ou site antes da primeira missão: os links vão agora, porque antes o portal não o conhecia. */
async function linksAoPortal(id: string): Promise<void> {
  const [v, p] = await Promise.all([versoes.estado(id), publicar.estado(id)]);
  const repositorio = v.repositorio;
  if (repositorio && repositorio !== "outro-site") comNomeNoPortal(id, (nome) => aparelho.repositorio(nome, enderecoDoRepositorio(repositorio)));
  if (p.publicado?.quando && !p.publicado.esperando) comNomeNoPortal(id, (nome) => aparelho.publicado(nome, p.publicado!.endereco));
}
const avisarMissoes = () => transmitir({ tipo: "missoes", missoes: motor.estado() });
/** Disco cheio ou travado não impede abrir nem tirar um projeto. */
function comProgresso(oQue: string, f: () => void): void {
  try {
    f();
  } catch (e) {
    console.error(`[missões] não deu para ${oQue}: ${(e as Error).message}`);
  }
}

// Conta ausente não vira outra conta: o agente fica parado com o aviso até o usuário escolher.
for (const projeto of carregarProjetos()) abrirSessao(projeto);

function resumoPerfis(): PerfilResumo[] {
  const lista = perfis.map((p): PerfilResumo => ({
    id: p.id,
    nome: p.nome,
    provedor: p.provedor,
    pasta: p.pasta,
    // A IA dizer que não há login vale mais que o arquivo existir.
    logado: identidades.de(p)?.semLogin ? false : logado(p),
    usoPercentual: usoPorPerfil.get(p.id),
    email: identidades.de(p)?.email,
    plano: identidades.de(p)?.plano,
    padrao: p.padrao,
  }));
  // A tela mostra a conta que o Codey vai mesmo usar, marcada pelo dono ou não.
  const usadas = PROVEDORES.map((x) => contaPadrao(lista, x)?.id);
  return lista.map((p) => ({ ...p, padrao: usadas.includes(p.id) }));
}

function estadoCompleto(): EstadoCompleto {
  return { perfis: resumoPerfis(), projetos: [...sessoes.values()].map((s) => s.resumo()) };
}

// A prévia dos projetos tem servidor e porta próprios: é outra origem, sem acesso nenhum a este.
const previa = await abrirPrevia({
  pasta: (id) => sessoes.get(id)?.projeto.pasta,
  painel: [`http://127.0.0.1:${PORTA}`, `http://localhost:${PORTA}`],
  proibidas: [DADOS],
});
const CABECALHOS = cabecalhosDoPainel(previa.origem);

const app = express();
// Host local em tudo (DNS rebinding); Origin do painel em tudo que age (CSRF). curl não manda Origin.
app.use((req, res, next) => {
  const leitura = req.method === "GET" || req.method === "HEAD";
  // No desenvolvimento o Vite põe scripts soltos na página: a política só vale no painel compilado.
  if (!DEV) res.set(CABECALHOS);
  const deFora = req.path.startsWith("/api") && deOutroSite(req.get("sec-fetch-site"));
  if (hostLocal(req.headers.host, PORTA) && !deFora && (leitura || origemLocal(req.headers.origin, PORTA))) return next();
  res.status(403).json({ erro: "Pedido recusado: só o próprio painel pode agir aqui." });
});
app.use("/api", express.json());

app.get("/api/estado", (_req, res) => {
  res.json(estadoCompleto());
});

// Login do Claude e do ChatGPT dentro da tela, pelo programa que vem com o app.
const loginIa = criarLoginIa({ identidade: (p) => motorDe(p.provedor)?.identidade?.(p) ?? Promise.resolve(undefined) });
const gestao = criarGestao({
  loginNaTela: loginIa,
  perfis,
  sessoes,
  abrirSessao,
  motor: motorDe,
  logado,
  resumoPerfis,
  transmitir: (e) => {
    transmitir(e);
    const p = e.tipo === "login" && e.fim ? perfis.find((x) => x.id === e.perfil) : undefined;
    if (p) void identidades.atualizar(p);
    // Conta nova (ex.: encontrada neste PC): busca o e-mail já, sem esperar os 5 min.
    if (e.tipo === "perfis") for (const x of perfis) if (!identidades.de(x) && logado(x)) void identidades.atualizar(x);
  },
  reavaliar,
  persistir,
  aoRemover: (id, pasta) => {
    comProgresso("guardar o progresso do projeto", () => motor.saiu({ id, pasta }));
    coordenador.esquecer(id);
    publicar.esquecer(id);
    aparelho.projetoRemovido(id);
  },
});
registrarGestao(gestao);
// Quem pensa é a IA do aluno, no limite dele: só o que ele acabou de pedir vale um pedido. O plano vale. O resumo ao abrir
// o projeto, a memória que aprende sozinha e o conserto de cada fala ficam sem IA: usam o que o app já sabe.
const PRAZO_PLANO_MS = 5 * 60_000;
function pensarPlano(id: string): Pensar | undefined {
  // O principal do projeto, na conta que o aluno pôs nele; se ele não sabe só conversar (Antigravity), o outro do projeto.
  const agente = sessoes.get(id)?.agentes.find((a) => motorDe(a.provedor)?.conversa);
  if (!agente) return undefined;
  return async (sistema, usuario, _json, _forte, sinal) => {
    const conta = perfis.find((p) => p.id === agente.perfil.id);
    if (!conta) throw new Error("A conta deste projeto saiu do Codey. Escolha outra no projeto.");
    const r = await perguntar({
      motor: motorDe(agente.provedor)!, conta, sistema, texto: usuario,
      sinal: sinal ?? new AbortController().signal,
      prazoMs: PRAZO_PLANO_MS,
      ...ias.ias[agente.provedor], // modelo e esforço de Ajustes: o plano decide o trabalho todo
      aoLimite: (info) => aoLimite(conta.id, info),
    });
    if (!r.ok) throw new Error(`${r.erro ?? "Pedido cancelado."}${r.motivo === "limite" ? " Não troco de conta sozinho: espere ou escolha outra no projeto." : ""}`);
    return r.texto;
  };
}
// O que o Codey sabe de cada projeto: guarda o que o dono mandou lembrar e serve ao coordenador, ao assistente e à correção da fala.
const memoria = criarMemoria({ sessoes, pensar: () => undefined });
const transmitirPlano = (e: EventoWs) => {
  transmitir(e);
  if (e.tipo === "plano") jarvis.aoPlano(e.projetoId, e.tarefas, !!e.aguardando);
};
const coordenador = criarCoordenador({
  sessoes,
  transmitir: transmitirPlano,
  pensar: (id, para) => (para === "plano" ? pensarPlano(id) : undefined),
  // Quem planeja não abre os arquivos: recebe o que o Codey guardou e o começo da apresentação do projeto.
  memoria: {
    cartao: (id) => {
      const p = sessoes.get(id);
      return [memoria.cartao(id), p ? apresentacao(p.projeto.pasta).slice(0, 2000) : ""].filter(Boolean).join("\n\n");
    },
  },
  gerarMidia: (pedido, projeto) => gerarMidia(pedido, { projeto, motor: motorDe, logado: contaLogada, lerChave }),
});
registrarRotas(app, { gestao, sessoes, persistir, reavaliar, liberar, coordenador, memoria });
const modelosDe = criarListaDeModelos({ motor: motorDe, conta: (p) => perfis.find((x) => x.id === contaPadrao(resumoPerfis(), p)?.id) });
app.get("/api/ias", (_req, res) => void res.json(ias));
app.post("/api/ias", (req, res) => {
  ias = salvarIas(req.body ?? {});
  res.json(ias);
});
app.get("/api/ias/:provedor/modelos", async (req, res) => {
  const p = PROVEDORES.find((x) => x === req.params.provedor);
  if (!p) return void res.status(404).json({ erro: "IA desconhecida." });
  try {
    res.json({ modelos: await modelosDe(p) });
  } catch (e) {
    console.error(`[ias] modelos do ${p}: ${(e as Error).message}`);
    res.status(502).json({ erro: "A IA não disse quais modelos tem. Confira o login da conta." });
  }
});
registrarMissoes(app, { motor, gestao, perfis: resumoPerfis, sessoes, avisar: avisarMissoes, comecou: linksAoPortal });
registrarExercicios(app, { semanas: motor.catalogo.exercicios, conta: aparelho.exercicios });
registrarOficina(app, {
  pasta: (id) => sessoes.get(id)?.projeto.pasta,
  painel: criarPainel(),
  endereco: previa.endereco,
  proibidas: [DADOS],
  mudou: (id) => void motor.conferir(id),
});
registrarVersoes(app, { versoes, github, conta: contaDoGithub, aoSalvar: (id, verde) => void (verde && motor.sinal(id, { tipo: "portao-verde" })) });
registrarPublicar(app, { nuvem: contaDaNuvem, publicar });
registrarInicio(app, { gestao, perfis: resumoPerfis, sessoes, loginIa });
registrarMcp(app, { sessoes, porta: PORTA, contexto: { motor: motorDe, logado: contaLogada, lerChave } }); // gerar_imagem e gerar_video

// Contas já logadas em pastas conhecidas deste PC, que o codey ainda não usa; o e-mail vem do programa da IA.
app.get("/api/contas/encontrar", async (_req, res) => {
  const achadas = procurarContas(homedir(), perfis.map((p) => p.pasta), (provedor, pasta) => contaLogada(provedor, { id: "", pasta }));
  const contas: ContaEncontrada[] = [];
  for (const c of achadas) {
    const i = await motorDe(c.provedor)?.identidade?.({ id: "encontrar", pasta: c.pasta }).catch(() => null);
    if (i?.semLogin) continue;
    const nome = nomeSugerido(c.pasta, i?.email, [...perfis.filter((p) => p.provedor === c.provedor).map((p) => p.nome), ...contas.filter((x) => x.provedor === c.provedor).map((x) => x.nome)]);
    contas.push({ ...c, nome, email: i?.email, plano: i?.plano });
  }
  res.json({ contas });
});

/** "Rodar mesmo assim". Sem provedor: todos os agentes em espera do projeto. Lança se nenhum está em espera. */
function liberar(projetoId: string, provedor?: Provedor): void {
  const alvos = (sessoes.get(projetoId)?.agentes ?? []).filter((a) => (!provedor || a.provedor === provedor) && a.status === "em_espera");
  if (!alvos.length) throw new Error("O projeto não está em espera.");
  for (const a of alvos) liberados.add(a.id);
  reavaliar();
}

// RF-18: transcrição local e roteamento da fala para o projeto.
const { transcritor } = rotasDeVoz(app, {
  sessoes,
  transmitir: (e) => transmitir(e),
  corrigir: (t) => jarvis.corrigir(t),
});

// Assistente de voz: rotas /api/jarvis e conversa contínua pelo /ws-voz.
const jarvis = montarJarvis(app, { sessoes, resumoPerfis, liberar, coordenador, transmitir: (e) => transmitir(e), transcritor, memoria, motor: motorDe, modelo: (p) => ias.ias[p].modelo, aoLimite, aoAbrirProjeto: (id) => aparelho.abriu(id), missao: (naTela) => ({ agora: motor.agora(naTela), proxima: motor.proxima()?.titulo }) });

registrarPortal(app, aparelho, sessoes);

app.use("/api", (_req, res) => {
  res.status(404).json({ erro: "Rota não encontrada." });
});

// JSON malformado e erros inesperados nas rotas.
app.use((erro: { status?: number; type?: string }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (erro?.type === "entity.parse.failed") return void res.status(400).json({ erro: "Corpo inválido." });
  console.error(erro);
  res.status(erro?.status && erro.status < 500 ? erro.status : 500).json({ erro: "Erro interno." });
});

const servidorHttp = createServer(app);

if (DEV) {
  // Import dinâmico com nome em variável: o check de tipos não depende do vite instalado.
  const nomeVite = "vite";
  const vite: any = await import(nomeVite);
  const v = await vite.createServer({
    configFile: join(RAIZ, "web", "vite.config.ts"),
    server: { middlewareMode: true, hmr: { server: servidorHttp } },
    appType: "spa",
  });
  app.use(v.middlewares);
} else {
  const dist = join(RAIZ, "web", "dist");
  const indice = join(dist, "index.html");
  app.use(express.static(dist));
  app.use((_req, res) => {
    if (existsSync(indice)) res.sendFile(indice);
    else res.status(503).type("text/plain; charset=utf-8").send("Painel não compilado. Rode npm run build.");
  });
}

// noServer: upgrades fora de /ws ficam para o HMR do vite.
const wss = new WebSocketServer({ noServer: true });
const wssVoz = new WebSocketServer({ noServer: true, maxPayload: 1 << 20 });
servidorHttp.on("upgrade", (req, socket, cabeca) => {
  const caminho = new URL(req.url ?? "/", "http://localhost").pathname;
  if (caminho !== "/ws" && caminho !== "/ws-voz") return;
  // O /ws mostra os projetos e o /ws-voz age neles: só a página do próprio painel conecta (sites abertos no navegador não).
  if (!pedidoLocal(req.headers, PORTA)) return void socket.destroy();
  if (caminho === "/ws") wss.handleUpgrade(req, socket, cabeca, (ws) => wss.emit("connection", ws, req));
  else wssVoz.handleUpgrade(req, socket, cabeca, (ws) => jarvis.conectar(ws));
});

function transmitir(evento: EventoWs): void {
  if (wss.clients.size === 0) return;
  const dados = JSON.stringify(evento);
  for (const cliente of wss.clients) {
    if (cliente.readyState === WebSocket.OPEN) cliente.send(dados);
  }
}

wss.on("connection", (ws) => {
  const evento: EventoWs = { tipo: "estado", ...estadoCompleto() };
  ws.send(JSON.stringify(evento));
  ws.send(JSON.stringify({ tipo: "portal", portal: aparelho.estado() } satisfies EventoWs));
  ws.send(JSON.stringify({ tipo: "missoes", missoes: motor.estado() } satisfies EventoWs));
});

servidorHttp.listen(PORTA, "127.0.0.1", () => {
  console.log(`Painel em http://localhost:${PORTA}${DEV ? " (dev)" : ""}`);
  for (const p of perfis) {
    const l = logado(p);
    console.log(`  perfil ${p.nome} (${p.provedor}): ${l === null ? "login desconhecido" : l ? "logado" : "sem login"} (${p.pasta})`);
  }
  aparelho.iniciar();
  contaDoGithub.iniciar();
  contaDaNuvem.iniciar();
  // Passo gravado antes de entrar na fila do portal (o app fechou no meio): entra agora.
  for (const id of sessoes.keys()) motor.enfileirar(id);
  const conferirMissoes = () => void Promise.all(motor.emAndamento().map((id) => motor.conferir(id)));
  conferirMissoes();
  setInterval(conferirMissoes, 2_000).unref();
  void identidades.atualizarTodos(perfis);
  setInterval(() => void identidades.atualizarTodos(perfis), 5 * 60_000).unref();
});

/** "Sair" do app do Windows (RF-20): interrompe os turnos em andamento e fecha o servidor. */
export async function encerrar(): Promise<void> {
  for (const s of sessoes.values()) if (s.ocupado) s.parar();
  for (const cliente of wss.clients) cliente.terminate();
  for (const cliente of wssVoz.clients) cliente.terminate();
  aparelho.encerrar();
  contaDoGithub.encerrar();
  contaDaNuvem.encerrar();
  publicar.encerrar();
  loginIa.cancelar();
  coordenador.encerrar();
  await jarvis.encerrar();
  await previa.fechar();
  const fechado = new Promise((resolve) => servidorHttp.close(resolve));
  servidorHttp.closeAllConnections();
  await fechado;
}
