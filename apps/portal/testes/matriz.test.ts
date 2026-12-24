// Quem pode abrir o quê. As rotas saem das pastas e as ações saem do que o Next publicou:
// tela, rota ou ação nova sem guarda (ou sem lugar nesta matriz) faz este arquivo falhar.
import { createHash, randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { acoesPublicadas, chamarAcao, formularios, navegadorDe, subirAmbiente } from "./ambiente";

type Navegador = ReturnType<typeof navegadorDe>;
type Nivel = "SESSAO" | "INSTRUTOR" | "ADMIN";

const SENHA = "senha-de-teste-123";
const app = new URL("../src/app/", import.meta.url);

// ---------- O que existe ----------

const arquivos = (readdirSync(app, { recursive: true }) as string[]).map((a) => a.replaceAll("\\", "/")).filter((a) => /(^|\/)(page\.tsx|route\.ts)$/.test(a));
const rotas = arquivos.map((arquivo) => ({
  arquivo,
  api: arquivo.endsWith("route.ts") && arquivo.startsWith("api/"),
  // "(grupo)" não aparece no endereço.
  modelo: `/${arquivo.replace(/\/?(page\.tsx|route\.ts)$/, "").split("/").filter((p) => p && !/^\(.*\)$/.test(p)).join("/")}`,
}));

/** Abertas a quem não entrou. Rota nova só entra aqui por decisão. */
const PUBLICAS = [
  "/",
  "/cadastro",
  "/entrar",
  "/offline",
  "/recuperar-senha",
  "/redefinir-senha/[token]",
  "/api/auth/[...nextauth]",
  "/api/cadastro",
  // Sem sessão de propósito: quem chama é o Codey. A chave do aparelho é a credencial, conferida mais abaixo.
  "/api/codey/aula",
  "/api/codey/exercicios",
  "/api/codey/parear",
  "/api/codey/passe",
  "/api/codey/progresso",
  "/api/codey/projeto",
  "/api/codey/publicado",
  "/api/fuse-admin/v1/[...rota]",
  "/api/health",
  "/api/pagamentos/aviso",
  "/api/recuperar-senha",
  "/api/redefinir-senha",
];
const nivelDaRota = (modelo: string): Nivel => (/^\/admin(\/|$)/.test(modelo) ? "ADMIN" : /^\/professor(\/|$)/.test(modelo) ? "INSTRUTOR" : "SESSAO");

const acoes = acoesPublicadas();

/** Quem pode chamar cada ação do servidor. */
const ACOES: Record<string, Nivel> = {
  ...Object.fromEntries(
    ["sair", "salvarDados", "trocarSenha", "marcarComoLidas", "responderExercicio", "concluirLicao", "entrarNaFila", "sairDaFila", "inscrever", "acompanhar", "cancelarPedido", "simular", "conectarComputador", "desconectarComputador"].map((a) => [a, "SESSAO"] as const),
  ),
  registrarPresenca: "INSTRUTOR",
  ...Object.fromEntries(
    [
      ...["criarPessoa", "redefinirSenhaDe", "definirPapel", "alternarSituacao", "liberarAcesso", "encerrarAcesso", "publicarCurso", "enviarAviso", "conferirAgora"],
      ...["salvarTurma", "adicionarEncontro", "gerarEncontrosEmSerie", "editarEncontro", "cancelarEncontro", "reativarEncontro", "removerEncontro", "adicionarMembro", "removerMembro", "chamarDaFila", "tirarDaFila"],
    ].map((a) => [a, "ADMIN"] as const),
  ),
};

// ---------- O cenário ----------

let amb: Awaited<ReturnType<typeof subirAmbiente>>;
let banco: PrismaClient;
const quem = {} as Record<"anonimo" | "alunoA" | "alunoB" | "alunoSuspenso" | "professor" | "outroProfessor" | "professorSuspenso" | "adminSuspenso" | "adminProvisorio" | "admin", Navegador>;
const ids = {} as Record<"A" | "B" | "turma" | "licao" | "pagamento" | "cobranca" | "encontro" | "sessao" | "missaoDaAula" | "pedido", string>;
const segredosDeA = ["Aluna Alfa", "alfa@exemplo.test", "(18) 90000-1111", "PC da Alfa", "Projeto da Alfa"];
const chaves = { A: `fcd_${randomBytes(32).toString("base64url")}`, B: `fcd_${randomBytes(32).toString("base64url")}`, suspenso: `fcd_${randomBytes(32).toString("base64url")}` };

/** O endereço de verdade de uma rota: sempre algo que é da aluna A. Parte variável nova precisa ser ensinada aqui. */
function endereco(modelo: string): string {
  const partes: Record<string, string> = {
    "/admin/alunos/[id]": ids.A,
    "/admin/inscricoes/[id]": ids.pagamento,
    "/admin/turmas/[id]": ids.turma,
    "/professor/turmas/[id]": ids.turma,
    "/app/licao/[id]": ids.licao,
    "/app/aula/[id]": ids.encontro,
    "/api/aula/[id]": ids.encontro,
    "/professor/aula/[id]": ids.encontro,
    "/app/inscricao/[id]": ids.pagamento,
    "/app/inscricao/cartao-de-teste/[cobranca]": ids.cobranca,
  };
  const chave = Object.keys(partes).find((p) => modelo === p || modelo.startsWith(`${p}/`));
  const pronto = chave ? chave.replace(/\[\w+\]$/, partes[chave]!) + modelo.slice(chave.length) : modelo;
  if (pronto.includes("[")) throw new Error(`Rota com parte variável nova: ensine ${modelo} à matriz.`);
  return pronto;
}

beforeAll(async () => {
  amb = await subirAmbiente({ PONTE_URL: "ws://127.0.0.1:9", PAGAMENTO: "simulado", ASAAS_WEBHOOK_TOKEN: randomBytes(24).toString("hex") });
  banco = new PrismaClient({ datasourceUrl: amb.env.DATABASE_URL });
  const novo = (ip: string) => navegadorDe(amb.url, ip);
  await novo("molde").json("/api/cadastro", { nome: "Molde", email: "molde@exemplo.test", senha: SENHA, confirmarSenha: SENHA, maior: true });
  const { senhaHash } = await banco.user.findUniqueOrThrow({ where: { email: "molde@exemplo.test" } });
  const conta = (nome: string, email: string, mais: object = {}) => banco.user.create({ data: { nome, email, senhaHash, ...mais } });
  const logado = async (email: string, senha = SENHA) => {
    const n = novo(email);
    expect(await n.entrar(email, senha), email).toBe(true);
    return n;
  };

  const a = await conta(segredosDeA[0]!, segredosDeA[1]!, { telefone: segredosDeA[2] });
  const b = await conta("Aluno Beta", "beta@exemplo.test");
  const suspenso = await conta("Aluno Suspenso", "suspenso@exemplo.test", { situacao: "SUSPENSO" });
  const professor = await conta("Professor Um", "prof1@exemplo.test", { papel: "INSTRUTOR" });
  await conta("Professor Dois", "prof2@exemplo.test", { papel: "INSTRUTOR" });
  const suspensoProf = await conta("Professor Suspenso", "prof3@exemplo.test", { papel: "INSTRUTOR", situacao: "SUSPENSO" });
  await conta("Admin Suspenso", "admin2@exemplo.test", { papel: "ADMIN", situacao: "SUSPENSO" });
  await conta("Admin Provisório", "admin3@exemplo.test", { papel: "ADMIN", precisaTrocarSenha: true });

  // Um pouco de tudo que tem dono, sempre da aluna A.
  const curso = await banco.course.update({ where: { slug: "fun-code" }, data: { publicado: true } });
  const modulo = await banco.module.create({ data: { courseId: curso.id, titulo: "Semana 1", ordem: 1 } });
  const licao = await banco.lesson.create({ data: { moduleId: modulo.id, titulo: "Lição", ordem: 1, conteudo: { blocos: [{ tipo: "texto", texto: "conteúdo pago" }] } } });
  const plano = await banco.plan.create({ data: { nome: "Teste", slug: "teste", precoCentavos: 0, cursos: { create: { courseId: curso.id } } } });
  const acesso = (userId: string) => banco.subscription.create({ data: { userId, planId: plano.id, status: "ATIVA", precoCentavos: 0, periodicidade: "UNICA", cicloFimEm: new Date(Date.now() + 86_400_000) } });
  await acesso(a.id);
  const turma = await banco.cohort.create({ data: { nome: "Turma da Alfa", courseId: curso.id, instrutorId: professor.id, modalidade: "ONLINE", linkOnline: "https://sala.exemplo.test/x", situacao: "EM_ANDAMENTO", membros: { create: { userId: a.id } } } });
  const daSuspensa = await banco.cohort.create({ data: { nome: "Turma do suspenso", courseId: curso.id, instrutorId: suspensoProf.id } });
  expect(daSuspensa.id).toBeTruthy();
  const encontro = await banco.cohortMeeting.create({ data: { cohortId: turma.id, ordem: 1, data: new Date(Date.now() + 86_400_000), modalidade: "REMOTO", linkOnline: "https://sala.exemplo.test/x" } });
  await banco.meetingAttendance.create({ data: { meetingId: encontro.id, userId: a.id, situacao: "PRESENTE" } });
  await banco.inscricao.create({ data: { userId: a.id, nome: a.nome, email: a.email, listaDeEspera: true, fila: "cidade:SP:palmital", cidade: "Palmital", modalidade: "PRESENCIAL", maioridadeConfirmadaEm: new Date(), aceiteEm: new Date() } });
  await banco.notification.create({ data: { userId: a.id, assunto: "aviso", titulo: "Recado da Alfa", corpo: "só dela", canal: "PLATAFORMA", status: "REGISTRADA" } });
  const computador = (userId: string, nomePc: string, chave: string) => banco.dispositivo.create({ data: { userId, nomePc, chaveHash: createHash("sha256").update(chave).digest("hex") } });
  await computador(a.id, "PC da Alfa", chaves.A);
  await computador(b.id, "PC do Beta", chaves.B);
  await computador(suspenso.id, "PC do Suspenso", chaves.suspenso);
  await banco.missao.create({ data: { id: "s01-m1", versao: 1, semana: 1, ordem: 1, conteudo: { modelo: "pagina", titulo: "missao-reservada", passos: [{}, {}] } } });
  await banco.projetoAluno.create({ data: { userId: a.id, nome: "Projeto da Alfa", tipo: "pagina", progresso: { create: { userId: a.id, missaoId: "s01-m1", versao: 1, passo: 1, feitoEm: new Date() } } } });
  await banco.pushSubscription.create({ data: { userId: a.id, endpoint: "https://fcm.googleapis.com/fcm/send/da-alfa", p256dh: "x", auth: "y" } });
  // Uma aula ao vivo da turma da Alfa, com anotação, resposta e uma votação aberta.
  const roteiro = await banco.lessonScript.create({
    data: {
      courseId: curso.id,
      ordem: 1,
      titulo: "Aula reservada da turma",
      passos: {
        create: [
          { ordem: 1, titulo: "Pergunta", blocos: { tipo: "votacao", missao: "s01-m1", titulo: "Pergunta", blocos: [], votacao: { pergunta: "Pergunta reservada", codigo: null, opcoes: ["um", "dois"], correta: 1, explicacao: "explicacao-reservada" }, notas: ["anotacao-reservada"] } },
          { ordem: 2, titulo: "Depois", blocos: { tipo: "ideia", titulo: "Depois", blocos: [{ tipo: "texto", texto: "slide-ainda-nao-visto" }] } },
        ],
      },
    },
  });
  const sessao = await banco.liveSession.create({ data: { scriptId: roteiro.id, meetingId: encontro.id, votacoes: { create: { passo: 1, pergunta: "Pergunta reservada", opcoes: ["um", "dois"] } } } });
  // A missão dela, com o convite aceito e um pedido de ajuda aberto.
  const missaoDaAula = await banco.missaoDaAula.create({ data: { liveSessionId: sessao.id, missaoId: "s01-m1", versao: 1, convites: { create: { userId: a.id, resposta: "comecou", respondidoEm: new Date() } } } });
  const pedido = await banco.pedidoAjuda.create({ data: { userId: a.id, missaoId: "s01-m1", missaoDaAulaId: missaoDaAula.id, passo: 2 } });
  Object.assign(ids, { encontro: encontro.id, sessao: sessao.id, missaoDaAula: missaoDaAula.id, pedido: pedido.id });
  const cobranca = `pay_teste${randomBytes(9).toString("hex")}`;
  const pagamento = await banco.payment.create({ data: { userId: a.id, valorCentavos: 119_000, descricao: "Fun Code só online", vencimentoEm: new Date(Date.now() + 86_400_000), formaPagamento: "CREDIT_CARD", provedor: "simulado", gatewayId: cobranca, linkPagamento: `/app/inscricao/cartao-de-teste/${cobranca}` } });
  await banco.cobrancaSimulada.create({ data: { id: cobranca, dados: { id: cobranca, status: "PENDING", value: 1190, externalReference: `funcode:${pagamento.id}`, deleted: false } } });
  Object.assign(ids, { A: a.id, B: b.id, turma: turma.id, licao: licao.id, pagamento: pagamento.id, cobranca });

  Object.assign(quem, {
    anonimo: novo("anonimo"),
    alunoA: await logado(a.email),
    alunoB: await logado(b.email),
    alunoSuspenso: await logado("suspenso@exemplo.test"),
    professor: await logado(professor.email),
    outroProfessor: await logado("prof2@exemplo.test"),
    professorSuspenso: await logado("prof3@exemplo.test"),
    adminSuspenso: await logado("admin2@exemplo.test"),
    adminProvisorio: await logado("admin3@exemplo.test"),
    admin: await logado(amb.admin.email, amb.admin.senha),
  });
});
afterAll(async () => {
  await banco?.$disconnect();
  await amb?.parar();
});

/** Todas as linhas de todas as tabelas, menos o que muda só de alguém entrar ou de uma tela ser vista. */
async function retrato(): Promise<Record<string, string>> {
  const tabelas = await banco.$queryRaw<{ t: string }[]>`SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`;
  const saida: Record<string, string> = {};
  for (const { t } of tabelas) {
    if (t === "sessions") continue;
    const [{ x }] = (await banco.$queryRawUnsafe(`SELECT coalesce(string_agg(l, E'\n' ORDER BY l), '') AS x FROM (SELECT (to_jsonb(r) - 'conferidoEm')::text AS l FROM "${t}" r) s`)) as [{ x: string }];
    saida[t] = x;
  }
  return saida;
}

/** O que a guarda decidiu. "passou" quer dizer que a função rodou. */
async function chamar(n: Navegador, acao: (typeof acoes)[number]): Promise<string> {
  const r = await chamarAcao(n, endereco(acao.telas[0]!), acao.id);
  await r.text();
  const destino = r.headers.get("x-action-redirect") ?? r.headers.get("location");
  return destino?.split(";")[0] ?? "passou";
}

// ---------- Rotas ----------

describe("rotas", () => {
  test("a lista de rotas abertas é exatamente a combinada", () => {
    expect(rotas.length).toBeGreaterThan(30);
    expect(PUBLICAS.filter((p) => !rotas.some((r) => r.modelo === p))).toEqual([]);
  });

  test("toda tela com login tem a guarda nela mesma, no nível da área", () => {
    // A moldura (layout) não basta: o Next pode mandar só o miolo da página.
    const GUARDA: Record<Nivel, RegExp> = {
      ADMIN: /await (exigirAdmin|turmaDoAdmin)\(/,
      INSTRUTOR: /await (exigirInstrutor|turmaDoProfessor)\(/,
      SESSAO: /await (exigirSessao|auth)\(/,
    };
    for (const { arquivo, modelo } of rotas.filter((r) => !PUBLICAS.includes(r.modelo))) {
      const fonte = readFileSync(new URL(arquivo, app), "utf8");
      expect(fonte, arquivo).toMatch(GUARDA[nivelDaRota(modelo)]);
      const corpo = fonte.slice(fonte.search(/export (default )?async function/));
      const consulta = corpo.search(/prisma\.|searchParams\)/);
      if (consulta >= 0) expect(corpo.search(GUARDA[nivelDaRota(modelo)]), `${arquivo}: a guarda vem antes da consulta`).toBeLessThan(consulta);
    }
  });

  test("quem não entrou é mandado para a entrada em toda rota que não é aberta", async () => {
    for (const { modelo, api } of rotas.filter((r) => !PUBLICAS.includes(r.modelo))) {
      const rota = endereco(modelo);
      if (api) for (const method of ["POST", "PUT", "PATCH", "DELETE"]) expect([401, 405], `${method} ${rota}`).toContain((await quem.anonimo.pedir(rota, { method, body: "{}" })).status);
      else {
        const entrada = modelo === "/entrar/destino" ? "/entrar" : `/entrar?proximo=${encodeURIComponent(rota)}`;
        expect(await quem.anonimo.vai(rota), rota).toBe(entrada);
        // Pedido parcial do Next: o desvio pode vir no cabeçalho ou, se a resposta já começou, no corpo.
        const r = await quem.anonimo.pedir(rota, { headers: { RSC: "1" } });
        const tudo = await r.text();
        expect(r.headers.get("location") === entrada || tudo.includes(`NEXT_REDIRECT;replace;${entrada};307;`), rota).toBe(true);
        for (const s of segredosDeA) expect(tudo, rota).not.toContain(s);
      }
    }
  });

  test("toda rota do admin recusa aluno, professor, suspenso e senha provisória", async () => {
    const doAdmin = rotas.filter((r) => nivelDaRota(r.modelo) === "ADMIN");
    expect(doAdmin.length).toBeGreaterThan(12);
    for (const { modelo } of doAdmin) {
      const rota = endereco(modelo);
      for (const n of ["alunoA", "alunoB", "alunoSuspenso", "professorSuspenso", "adminSuspenso"] as const) expect(await quem[n].vai(rota), `${n} em ${rota}`).toBe("/app?erro=sem-permissao");
      for (const n of ["professor", "outroProfessor"] as const) expect(await quem[n].vai(rota), `${n} em ${rota}`).toBe("/professor?erro=sem-permissao");
      expect(await quem.adminProvisorio.vai(rota), rota).toBe("/trocar-senha");
      expect(await quem.admin.vai(rota), rota).toBe("200");
    }
  });

  test("toda rota do professor recusa aluno e suspenso, e a turma só abre para o professor dela", async () => {
    for (const { modelo } of rotas.filter((r) => nivelDaRota(r.modelo) === "INSTRUTOR")) {
      const rota = endereco(modelo);
      for (const n of ["alunoA", "alunoB", "professorSuspenso", "adminSuspenso"] as const) expect(await quem[n].vai(rota), `${n} em ${rota}`).toBe("/app?erro=sem-permissao");
      expect(await quem.professor.vai(rota), rota).toBe("200");
      expect(await quem.outroProfessor.vai(rota), rota).toBe(modelo.includes("[") ? "404" : "200");
    }
  });

  test("o aluno B não abre nem lê nada da aluna A, em nenhuma tela", async () => {
    for (const { modelo } of rotas.filter((r) => !r.api && nivelDaRota(r.modelo) === "SESSAO" && !PUBLICAS.includes(r.modelo))) {
      const rota = endereco(modelo);
      for (const n of ["alunoB", "alunoSuspenso"] as const) {
        if (modelo.includes("[")) expect(await quem[n].vai(rota), `${n} em ${rota}`).toBe("404");
        for (const headers of [{}, { RSC: "1" }] as Record<string, string>[]) {
          const tudo = await (await quem[n].pedir(rota, { headers })).text();
          for (const s of [...segredosDeA, ids.A, "Recado da Alfa", "conteúdo pago", "sala.exemplo.test"]) expect(tudo, `${n} em ${rota}`).not.toContain(s);
        }
      }
    }
  });

  test("nenhuma tela manda resumo de senha, token de sessão ou inscrição de aviso ao navegador", async () => {
    for (const { modelo } of rotas.filter((r) => !r.api && !PUBLICAS.includes(r.modelo))) {
      for (const headers of [{}, { RSC: "1" }] as Record<string, string>[]) {
        expect(await (await quem.admin.pedir(endereco(modelo), { headers })).text(), modelo).not.toMatch(/\$2[aby]\$\d\d\$|senhaHash|tokenHash|chaveHash|codigoHash|p256dh/);
      }
    }
  });
});

// ---------- Rotas da aula ao vivo ----------

describe("aula ao vivo", () => {
  const api = (resto = "") => `/api/aula/${ids.encontro}${resto}`;
  const inventada = (resto = "") => `/api/aula/clnaoexiste000000000000000${resto}`;
  const comando = (n: Navegador, caminho: string, extra: object = {}) => n.json(caminho, { acao: "ir", sessao: ids.sessao, de: 1, para: 2, ...extra });
  const voto = (n: Navegador, caminho: string) => n.json(caminho, { sessao: ids.sessao, passo: 1, opcao: 0, userId: ids.A });
  const ajuda = (n: Navegador, caminho: string, pedir: boolean) => n.json(caminho, { missao: ids.missaoDaAula, pedir, userId: ids.A });
  const retratoDaAula = async () => {
    const r = await retrato();
    return [r.live_sessions, r.votacoes, r.votos, r.missoes_da_aula, r.convites_missao, r.pedidos_ajuda];
  };

  test("cada rota e cada comando recusam quem não é da aula, sem dizer que ela existe", async () => {
    const antes = await retratoDaAula();
    const acoes = ["comecar", "ir", "abrir-votacao", "encerrar-votacao", "abrir-missao", "fechar-missao", "atender", "encerrar"];
    const esperado = {
      // aluno, voto e ajuda, professor e telão
      anonimo: [401, 401, 401, 401],
      alunoB: [404, 404, 404, 404],
      alunoSuspenso: [403, 403, 404, 404],
      adminProvisorio: [403, 403, 403, 403],
      outroProfessor: [404, 404, 404, 404],
      professorSuspenso: [403, 403, 404, 404],
      adminSuspenso: [403, 403, 404, 404],
      alunoA: [200, -1, 404, 404],
      professor: [404, 404, 200, 200],
      admin: [404, 404, 200, 200],
    } as const;
    for (const [nome, [aluno, votar, prof, telao]] of Object.entries(esperado)) {
      const n = quem[nome as keyof typeof quem];
      for (const [rota, fim] of [["", aluno], ["/professor", prof], ["/telao", telao]] as const) {
        const r = await n.pedir(api(rota));
        expect(r.status, `${nome} em GET ${rota || "/"}`).toBe(fim);
        const corpo = await r.text();
        if (fim !== 200) {
          expect(corpo, nome).not.toMatch(/reservad|slide-ainda|Turma da Alfa/);
          // A mesma resposta de uma aula que não existe.
          const falso = await n.pedir(inventada(rota));
          expect([falso.status, await falso.text()], `${nome} em ${rota}`).toEqual([fim, corpo]);
        }
      }
      if (votar >= 0) expect((await voto(n, api("/voto"))).status, `${nome} votando`).toBe(votar);
      if (votar >= 0) for (const pedir of [true, false]) expect((await ajuda(n, api("/ajuda"), pedir)).status, `${nome} e a ajuda`).toBe(votar);
      if (prof !== 200) for (const acao of acoes) expect((await comando(n, api("/professor"), { acao, semana: 1, passo: 1, pedido: ids.pedido })).status, `${nome} manda ${acao}`).toBe(prof);
    }
    // Formulário de outro site (sem JSON) não vale nem com a sessão certa.
    expect((await quem.professor.pedir(api("/professor"), { method: "POST", body: new URLSearchParams({ acao: "encerrar", sessao: ids.sessao }) })).status).toBe(400);
    expect((await quem.alunoA.pedir(api("/voto"), { method: "POST", body: new URLSearchParams({ sessao: ids.sessao, passo: "1", opcao: "0" }) })).status).toBe(400);
    expect((await quem.alunoA.pedir(api("/ajuda"), { method: "POST", body: new URLSearchParams({ missao: ids.missaoDaAula, pedir: "true" }) })).status).toBe(400);
    expect(await retratoDaAula()).toEqual(antes);
  });

  test("aluno da turma e telão não recebem anotação, resposta certa nem o que ainda não foi mostrado", async () => {
    for (const [n, caminho] of [[quem.alunoA, api()], [quem.alunoA, api("?passo=2")], [quem.alunoA, `/app/aula/${ids.encontro}`]] as const) {
      const r = await n.pedir(caminho);
      expect(r.status, caminho).toBe(200);
      const corpo = await r.text();
      expect(corpo, caminho).toContain("Pergunta reservada");
      expect(corpo, caminho).not.toMatch(/anotacao-reservada|explicacao-reservada|slide-ainda-nao-visto|correta|totais/);
    }
    // O estado do telão só aponta o passo: os slides vêm junto com a página, já sem segredo.
    const estado = await (await quem.professor.pedir(api("/telao"))).text();
    expect(estado).not.toMatch(/reservad|correta|totais/);
    for (const headers of [{}, { RSC: "1" }] as Record<string, string>[]) {
      const telao = await (await quem.professor.pedir(`/professor/aula/${ids.encontro}/telao`, { headers })).text();
      expect(telao).not.toMatch(/anotacao-reservada|explicacao-reservada|correta/);
    }
  });

  test("o professor vê a missão, o passo e a situação, e mais nada do aluno", async () => {
    const estado = await (await quem.professor.pedir(api("/professor"))).json();
    expect(estado.missao).toEqual({
      id: ids.missaoDaAula,
      missao: "s01-m1",
      titulo: "missao-reservada",
      total: 2,
      aberta: true,
      alunos: [{ nome: "Aluna Alfa", situacao: "fazendo", passo: 2, parado: null, ajuda: { id: ids.pedido, passo: 2, ha: 0 } }],
    });
    const tudo = JSON.stringify(estado) + (await (await quem.professor.pedir(`/professor/aula/${ids.encontro}`, { headers: { RSC: "1" } })).text());
    for (const s of ["PC da Alfa", "Projeto da Alfa", "alfa@exemplo.test", ids.A]) expect(tudo).not.toContain(s);
    // O telão, que a sala inteira vê, não mostra quem travou.
    expect(await (await quem.professor.pedir(`/professor/aula/${ids.encontro}/telao`, { headers: { RSC: "1" } })).text() + (await (await quem.professor.pedir(api("/telao"))).text())).not.toContain("Aluna Alfa");
  });

  test("o voto é de quem está na sessão, e o comando não vale para a aula de outro encontro", async () => {
    expect((await voto(quem.alunoA, api("/voto"))).status).toBe(200);
    expect(await banco.voto.findMany({ select: { userId: true } })).toEqual([{ userId: ids.A }]);
    // O professor de outra turma manda o id desta sessão no encontro dele.
    const outro = await banco.user.findUniqueOrThrow({ where: { email: "prof2@exemplo.test" } });
    const curso = await banco.course.findUniqueOrThrow({ where: { slug: "fun-code" } });
    const dele = await banco.cohort.create({ data: { nome: "Turma do outro", courseId: curso.id, instrutorId: outro.id, encontros: { create: { ordem: 1, data: new Date() } } }, include: { encontros: true } });
    const antes = await banco.liveSession.findUniqueOrThrow({ where: { id: ids.sessao } });
    for (const acao of ["ir", "encerrar-votacao", "abrir-missao", "fechar-missao", "atender", "encerrar"]) expect((await comando(quem.outroProfessor, `/api/aula/${dele.encontros[0]!.id}/professor`, { acao, passo: 1, pedido: ids.pedido })).status).toBe(200);
    expect(await banco.liveSession.findUniqueOrThrow({ where: { id: ids.sessao } })).toEqual(antes);
    expect(await banco.votacao.count({ where: { encerradaEm: null } })).toBe(1);
    expect(await banco.missaoDaAula.count({ where: { fechadaEm: null } })).toBe(1);
    expect(await banco.pedidoAjuda.count({ where: { atendidoEm: null, canceladoEm: null } })).toBe(1);
  });

  test("quem sai da turma perde a aula e o resumo", async () => {
    await banco.liveSession.update({ where: { id: ids.sessao }, data: { encerradaEm: new Date() } });
    expect(await quem.alunoA.vai(`/app/aula/${ids.encontro}`)).toBe("200");
    for (const n of ["alunoB", "alunoSuspenso"] as const) expect(await quem[n].vai(`/app/aula/${ids.encontro}`), n).toBe("404");
    const membro = await banco.cohortMember.findFirstOrThrow({ where: { userId: ids.A, cohortId: ids.turma } });
    await banco.cohortMember.delete({ where: { id: membro.id } });
    expect([await quem.alunoA.vai(`/app/aula/${ids.encontro}`), (await quem.alunoA.pedir(api())).status]).toEqual(["404", 404]);
    await banco.cohortMember.create({ data: { userId: ids.A, cohortId: ids.turma } });
  });
});

// ---------- Rotas do Codey ----------

describe("rotas do Codey", () => {
  const passo = { versao: 1, tipo: "passo-feito", projeto: "Projeto da Alfa", missao: { id: "s01-m1", versao: 1, passo: 2 }, comGuia: true, feitoEm: new Date().toISOString() };
  const com = (chave: string | null, init: RequestInit = {}): RequestInit => ({ ...init, headers: { "Content-Type": "application/json", ...(chave && { Authorization: `Bearer ${chave}` }) } });

  test("sem chave, com chave errada ou só com a sessão do portal, ninguém passa", async () => {
    const pedirAjuda = JSON.stringify({ versao: 1, tipo: "pedir-ajuda", convite: ids.missaoDaAula, passo: 1 });
    for (const n of ["anonimo", "alunoA", "admin"] as const) {
      for (const chave of [null, "x", `fcd_${"a".repeat(43)}`]) {
        expect((await quem[n].pedir("/api/codey/aula", com(chave))).status, n).toBe(401);
        expect((await quem[n].pedir("/api/codey/aula", com(chave, { method: "POST", body: pedirAjuda }))).status, n).toBe(401);
        expect((await quem[n].pedir("/api/codey/progresso", com(chave))).status, n).toBe(401);
        expect((await quem[n].pedir("/api/codey/progresso", com(chave, { method: "POST", body: JSON.stringify(passo) }))).status, n).toBe(401);
      }
      for (const method of ["GET", "DELETE"]) expect((await quem[n].pedir("/api/codey/parear", com(null, { method }))).status, n).toBe(401);
    }
    expect((await quem.anonimo.pedir("/api/codey/progresso", com(chaves.suspenso))).status).toBe(403);
  });

  test("o dono é o da chave: B não lê nem grava no projeto de A, nem com a sessão de A no mesmo pedido", async () => {
    const deA = async () => banco.progressoMissao.findMany({ where: { userId: ids.A } });
    const antes = await deA();
    for (const n of [quem.anonimo, quem.alunoA]) {
      expect((await (await n.pedir("/api/codey/progresso", com(chaves.B))).json()).passos.filter((p: { missao: { passo: number } }) => p.missao.passo === 1)).toEqual([]);
      expect((await n.pedir("/api/codey/progresso", com(chaves.B, { method: "POST", body: JSON.stringify(passo) }))).status).toBe(200);
      for (const extra of [{ userId: ids.A }, { aluno: ids.A }]) expect((await n.pedir("/api/codey/progresso", com(chaves.B, { method: "POST", body: JSON.stringify({ ...passo, ...extra }) }))).status).toBe(400);
    }
    expect(await deA()).toEqual(antes);
    expect(await banco.progressoMissao.count({ where: { userId: ids.B } })).toBe(1);
    expect((await (await quem.anonimo.pedir("/api/codey/progresso", com(chaves.A))).json()).passos).toMatchObject([{ projeto: "Projeto da Alfa", missao: { passo: 1 } }]);
  });

  test("link do repositório: só com a chave, só no projeto do dono dela e só endereço do GitHub", async () => {
    const link = { versao: 1, tipo: "projeto-no-github", projeto: "Projeto da Alfa", github: "https://github.com/aluna-alfa/minha-pagina" };
    const mandar = (n: Navegador, chave: string | null, corpo: object = link) => n.pedir("/api/codey/projeto", com(chave, { method: "POST", body: JSON.stringify(corpo) }));
    const deA = () => banco.projetoAluno.findFirstOrThrow({ where: { userId: ids.A } });
    for (const n of ["anonimo", "alunoA", "admin"] as const) for (const chave of [null, "x", `fcd_${"a".repeat(43)}`]) expect((await mandar(quem[n], chave)).status, n).toBe(401);
    expect((await mandar(quem.anonimo, chaves.suspenso)).status).toBe(403);
    // B tem um projeto com o mesmo nome: o link vai para o dele, nunca para o de A.
    expect((await mandar(quem.alunoA, chaves.B)).status).toBe(200);
    expect((await deA()).linkGithub).toBeNull();
    expect((await mandar(quem.anonimo, chaves.B, { ...link, projeto: "Não existe" })).status).toBe(409);
    expect(await banco.projetoAluno.count({ where: { userId: ids.B } })).toBe(1);
    for (const ruim of [{ github: "https://github.com.mau.test/a/b" }, { github: "http://github.com/a/b" }, { github: "https://x:y@github.com/a/b" }, { github: "https://github.com/a/b/tree/main" }, { github: "javascript:alert(1)" }, { userId: ids.A }, { frase: "Cria a página" }, { arquivos: ["a.txt"] }])
      expect((await mandar(quem.anonimo, chaves.A, { ...link, ...ruim })).status, JSON.stringify(ruim)).toBe(400);
    expect((await mandar(quem.anonimo, chaves.A)).status).toBe(200);
    expect((await deA()).linkGithub).toBe(link.github);
  });

  test("link publicado: só com a chave, só no projeto do dono dela, só endereço do Pages, e nulo tira", async () => {
    const link = { versao: 1, tipo: "projeto-publicado", projeto: "Projeto da Alfa", endereco: "https://pagina-da-alfa.pages.dev" };
    const mandar = (n: Navegador, chave: string | null, corpo: object = link) => n.pedir("/api/codey/publicado", com(chave, { method: "POST", body: JSON.stringify(corpo) }));
    const deA = () => banco.projetoAluno.findFirstOrThrow({ where: { userId: ids.A } });
    for (const n of ["anonimo", "alunoA", "admin"] as const) for (const chave of [null, "x", `fcd_${"a".repeat(43)}`]) expect((await mandar(quem[n], chave)).status, n).toBe(401);
    expect((await mandar(quem.anonimo, chaves.suspenso)).status).toBe(403);
    expect((await mandar(quem.alunoA, chaves.B)).status).toBe(200);
    expect((await deA()).linkPublicado).toBeNull();
    expect((await mandar(quem.anonimo, chaves.B, { ...link, projeto: "Não existe" })).status).toBe(409);
    expect(await banco.projetoAluno.count({ where: { userId: ids.B } })).toBe(1);
    for (const ruim of [{ endereco: "https://a.pages.dev.mau.test" }, { endereco: "http://a.pages.dev" }, { endereco: "https://x:y@a.pages.dev" }, { endereco: "https://a.pages.dev/x" }, { endereco: "javascript:alert(1)" }, { userId: ids.A }, { arquivos: ["index.html"] }])
      expect((await mandar(quem.anonimo, chaves.A, { ...link, ...ruim })).status, JSON.stringify(ruim)).toBe(400);
    const github = (await deA()).linkGithub;
    expect((await mandar(quem.anonimo, chaves.A)).status).toBe(200);
    expect(await deA()).toMatchObject({ linkPublicado: link.endereco, linkGithub: github });
    expect((await mandar(quem.anonimo, chaves.A, { ...link, endereco: null })).status).toBe(200);
    expect(await deA()).toMatchObject({ linkPublicado: null, linkGithub: github });
  });

  test("os links na tela Acompanhar: só os da própria pessoa, e só o que os contratos aceitam", async () => {
    const [repositorio, site] = ["https://github.com/aluna-alfa/so-dela", "https://so-dela.pages.dev"];
    const guardar = (linkGithub: string | null, linkPublicado: string | null) => banco.projetoAluno.updateMany({ where: { userId: ids.A }, data: { linkGithub, linkPublicado } });
    const tela = async (n: Navegador) => (await n.pedir("/app/acompanhar")).text();
    await guardar(repositorio, site);
    const html = await tela(quem.alunoA);
    for (const x of [repositorio, site]) expect(html).toMatch(new RegExp(`<a href="${x}" target="_blank" rel="noopener noreferrer"`));
    for (const n of ["anonimo", "alunoB", "alunoSuspenso", "professor", "admin"] as const) expect(await tela(quem[n]), n).not.toMatch(/so-dela/);
    // Uma linha ruim no banco não vira link.
    await guardar("javascript:alert(1)//so-dela", "https://so-dela.pages.dev.mau.test");
    expect(await tela(quem.alunoA)).not.toMatch(/so-dela/);
    await guardar(null, null);
  });

  test("bilhete da ponte: só com sessão que vale, e sempre da própria pessoa", async () => {
    const pedir = (n: Navegador) => n.json("/api/ponte/bilhete", { userId: ids.A, sessaoId: "x" });
    expect([(await pedir(quem.anonimo)).status, (await pedir(quem.alunoSuspenso)).status, (await pedir(quem.adminProvisorio)).status]).toEqual([401, 403, 403]);
    // Sem o corpo em JSON (formulário de outro site) não sai bilhete.
    expect((await quem.alunoB.pedir("/api/ponte/bilhete", { method: "POST", body: new URLSearchParams({ a: "1" }) })).status).toBe(400);
    expect((await pedir(quem.alunoB)).status).toBe(200);
    expect(await banco.bilhetePonte.findMany({ select: { sessao: { select: { userId: true } } } })).toEqual([{ sessao: { userId: ids.B } }]);
  });
});

// ---------- Ações ----------

describe("ações do servidor", () => {
  test("toda ação publicada está na matriz, com quem pode chamar", () => {
    expect(acoes.map((a) => a.nome).sort()).toEqual(Object.keys(ACOES).sort());
  });

  test("cada ação recusa quem está abaixo do nível dela, e nada muda no banco", async () => {
    const antes = await retrato();
    for (const a of acoes) {
      expect(await chamar(quem.anonimo, a), `anônimo em ${a.nome}`).toMatch(/^\/entrar/);
      if (!["sair", "trocarSenha"].includes(a.nome)) expect(await chamar(quem.adminProvisorio, a), `senha provisória em ${a.nome}`).toBe("/trocar-senha");
      if (ACOES[a.nome] === "SESSAO") continue;
      for (const n of ["alunoA", "alunoSuspenso", "professorSuspenso", "adminSuspenso"] as const) expect(await chamar(quem[n], a), `${n} em ${a.nome}`).toBe("/app?erro=sem-permissao");
      if (ACOES[a.nome] === "ADMIN") expect(await chamar(quem.professor, a), `professor em ${a.nome}`).toBe("/professor?erro=sem-permissao");
    }
    expect(await retrato()).toEqual(antes);
  });

  test("todos os formulários da aluna A, enviados pelo aluno B, não mudam nada dela", async () => {
    const dela = async () => Object.fromEntries(Object.entries(await retrato()).map(([t, linhas]) => [t, linhas.split("\n").filter((l) => l.includes(ids.A) || l.includes(ids.cobranca)).join("\n")]));
    const antes = await dela();
    let enviados = 0;
    for (const { modelo } of rotas.filter((r) => !r.api && nivelDaRota(r.modelo) === "SESSAO" && !PUBLICAS.includes(r.modelo))) {
      for (const f of await formularios(quem.alunoA, endereco(modelo))) {
        // Sair encerra a sessão do próprio B, e não diz nada sobre A.
        if (f.html.includes('aria-label="Sair"') || f.html.includes(">Sair<")) continue;
        await f.enviar(quem.alunoB, { nome: "Trocado", telefone: "0", atual: "x", nova: "x", confirmar: "x" });
        enviados++;
      }
    }
    expect(enviados).toBeGreaterThan(5);
    expect(await dela()).toEqual(antes);
  });

  test("avisos do aparelho: o dono vem da sessão, e um aluno não apaga a inscrição do outro", async () => {
    const endpoint = "https://fcm.googleapis.com/fcm/send/da-alfa";
    await quem.alunoB.pedir("/api/push/inscrever", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint }) });
    expect(await banco.pushSubscription.count({ where: { endpoint, userId: ids.A } })).toBe(1);
    await quem.alunoB.json("/api/push/inscrever", { endpoint: "https://fcm.googleapis.com/fcm/send/do-beta", keys: { p256dh: "x", auth: "y" }, userId: ids.A });
    expect(await banco.pushSubscription.findFirst({ where: { endpoint: { endsWith: "do-beta" } } })).toMatchObject({ userId: ids.B });
  });
});
