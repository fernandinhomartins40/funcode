/**
 * Conector Fuse Admin v1 (/api/fuse-admin/v1) para o painel Fuse Control.
 * Chamadas assinadas com HMAC; sem FUSE_ADMIN_KEY (32+) tudo responde 404.
 * Lista só instrutores e quem assinou um plano pago: alunos do acesso
 * gratuito e administradores ficam de fora. O /admin inteiro, com todos, está
 * em /internal (`fuse-admin-interno.ts`), pela mesma assinatura.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma, type Prisma } from "@funcode/db";
import { comoPainel } from "./ator-do-painel";
import { notificar } from "./notificacoes";

const PREFIXO = "/fuse-admin/v1";
const JANELA_MS = 5 * 60_000;
const MAX = 200;

class ErroConector extends Error {
  constructor(readonly status: number, mensagem: string) {
    super(mensagem);
  }
}

const assinaturaPaga = {
  concedidaManualmente: false,
  status: { not: "PENDENTE" },
  // Pagamento de teste não é cliente nem receita.
  OR: [{ gatewayProvedor: null }, { gatewayProvedor: { not: "simulado" } }],
} satisfies Prisma.SubscriptionWhereInput;

const contasVisiveis: Prisma.UserWhereInput = {
  OR: [
    { papel: "INSTRUTOR" },
    { papel: "ALUNO", assinaturas: { some: assinaturaPaga } },
  ],
};

const selecao = {
  id: true,
  nome: true,
  email: true,
  telefone: true,
  papel: true,
  situacao: true,
  criadoEm: true,
  assinaturas: {
    where: assinaturaPaga,
    orderBy: { criadoEm: "desc" },
    take: 1,
    select: { plan: { select: { nome: true } } },
  },
} satisfies Prisma.UserSelect;

type Conta = Prisma.UserGetPayload<{ select: typeof selecao }>;

function mapear(u: Conta) {
  return {
    id: u.id,
    name: u.nome,
    email: u.email,
    phone: u.telefone,
    plan: u.assinaturas[0]?.plan.nome ?? null,
    status: u.situacao === "SUSPENSO" ? "blocked" : "active",
    created_at: u.criadoEm.toISOString(),
  };
}

async function buscarConta(id: string): Promise<Conta> {
  const u = await prisma.user.findFirst({ where: { id, ...contasVisiveis }, select: selecao });
  if (!u) throw new ErroConector(404, "Usuário não encontrado.");
  return u;
}

function data(v: string | null, padrao: Date): Date {
  const d = v ? new Date(v) : padrao;
  if (Number.isNaN(d.getTime())) throw new ErroConector(400, "Data inválida.");
  return d;
}

const pagina = (q: URLSearchParams) => Math.max(1, Math.floor(Number(q.get("page")) || 1));

async function saude() {
  let db = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    db = "fail";
  }
  return { ok: db === "ok", version: process.env.npm_package_version ?? "0.0.0", checks: { db } };
}

async function metricas(q: URLSearchParams) {
  const ate = data(q.get("to"), new Date());
  const de = data(q.get("from"), new Date(ate.getTime() - 30 * 86_400_000));
  // Só há o carimbo do último acesso: os ativos são exatos quando "to" é hoje.
  const ativos = (dias: number) =>
    prisma.user.count({
      where: {
        papel: "ALUNO",
        ultimoAcessoEm: { gte: new Date(ate.getTime() - dias * 86_400_000), lte: ate },
      },
    });
  const [signups, diario, mensal, pagantes, receita] = await Promise.all([
    prisma.user.count({ where: { papel: "ALUNO", criadoEm: { gte: de, lte: ate } } }),
    ativos(1),
    ativos(30),
    prisma.user.count({
      where: {
        papel: "ALUNO",
        assinaturas: {
          some: { ...assinaturaPaga, status: { in: ["ATIVA", "INADIMPLENTE"] } },
        },
      },
    }),
    prisma.payment.aggregate({
      _sum: { valorCentavos: true },
      where: { status: "PAGO", pagoEm: { gte: de, lte: ate }, OR: [{ provedor: null }, { provedor: { not: "simulado" } }] },
    }),
  ]);
  return {
    signups,
    active_daily: diario,
    active_monthly: mensal,
    paying: pagantes,
    revenue_cents: receita._sum.valorCentavos ?? 0,
    currency: "BRL",
  };
}

async function listar(q: URLSearchParams) {
  const page = pagina(q);
  const porPagina = Math.min(MAX, Math.max(1, Math.floor(Number(q.get("per_page")) || 50)));
  const status = q.get("status");
  // Não existe conta pendente neste app.
  if (status === "pending") return { total: 0, page, users: [] };

  const termo = q.get("q")?.trim();
  const contem = { contains: termo, mode: "insensitive" as const };
  const where: Prisma.UserWhereInput = {
    AND: [
      contasVisiveis,
      termo ? { OR: [{ nome: contem }, { email: contem }, { telefone: contem }] } : {},
      status === "blocked" ? { situacao: "SUSPENSO" } : status === "active" ? { situacao: "ATIVO" } : {},
    ],
  };
  const [total, contas] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: selecao,
      orderBy: [{ criadoEm: "desc" }, { id: "asc" }],
      skip: (page - 1) * porPagina,
      take: porPagina,
    }),
  ]);
  return { total, page, users: contas.map(mapear) };
}

async function agir(id: string, cru: string) {
  let corpo: Record<string, unknown>;
  try {
    corpo = Object(JSON.parse(cru));
  } catch {
    throw new ErroConector(400, "Corpo não é JSON válido.");
  }
  const { action } = corpo;
  if (action !== "block" && action !== "unblock") {
    throw new ErroConector(400, "Ação não suportada neste app.");
  }
  const motivo = typeof corpo.reason === "string" ? corpo.reason.trim() : "";
  const ator = typeof corpo.actor === "string" ? corpo.actor.trim() : "";
  if (!motivo || !ator) throw new ErroConector(400, "Informe reason e actor.");

  const conta = await buscarConta(id);
  // Este conector só cuida de assinante. Alguém da equipe se suspende em Pessoas, no próprio portal.
  if (conta.papel !== "ALUNO") throw new ErroConector(400, "Ação só vale para assinantes.");
  const bloquear = action === "block";
  const situacao = bloquear ? "SUSPENSO" : "ATIVO";

  if (conta.situacao !== situacao) {
    await prisma.$transaction([
      prisma.user.update({ where: { id }, data: { situacao } }),
      prisma.adminAuditLog.create({
        data: {
          atorNome: `Fuse Control (${ator.slice(0, 150)})`,
          acao: bloquear ? "aluno.suspenso" : "aluno.reativado",
          entidade: "User",
          entidadeId: id,
          resumo: `${conta.nome}: conta ${conta.situacao} → ${situacao}. Motivo: ${motivo}`.slice(0, 500),
          dados: { via: "fuse-control" },
        },
      }),
    ]);
    // A pessoa é avisada da mudança.
    await notificar({
      userId: id,
      assunto: bloquear ? "conta.suspensa" : "conta.reativada",
      titulo: bloquear ? "Seu acesso foi suspenso" : "Seu acesso foi reativado",
      corpo: bloquear
        ? `Olá, ${conta.nome}. Seu acesso foi suspenso. O seu progresso continua guardado. Fale com o suporte.`
        : `Olá, ${conta.nome}. Seu acesso foi reativado. Você pode continuar de onde parou.`,
      link: "/app",
      porEmail: true,
      autorNome: "Administração",
    });
  }
  return { ok: true, user: mapear(await buscarConta(id)) };
}

const STATUS = {
  active: ["ATIVA"],
  past_due: ["INADIMPLENTE"],
  canceled: ["CANCELADA", "EXPIRADA", "SUSPENSA"],
  trialing: [],
} as const;

const MESES = { MENSAL: 1, TRIMESTRAL: 3, SEMESTRAL: 6, ANUAL: 12, UNICA: 0 } as const;

async function assinaturas(q: URLSearchParams) {
  const filtro = q.get("status") as keyof typeof STATUS | null;
  if (filtro && !Object.hasOwn(STATUS, filtro)) throw new ErroConector(400, "Status inválido.");
  const lista = await prisma.subscription.findMany({
    where: {
      concedidaManualmente: false,
      periodicidade: { not: "UNICA" },
      status: { in: filtro ? [...STATUS[filtro]] : Object.values(STATUS).flat() },
    },
    orderBy: [{ criadoEm: "desc" }, { id: "asc" }],
    skip: (pagina(q) - 1) * MAX,
    take: MAX,
    select: {
      userId: true,
      status: true,
      precoCentavos: true,
      periodicidade: true,
      cicloFimEm: true,
      plan: { select: { nome: true } },
    },
  });
  return {
    subscriptions: lista.map((s) => {
      const anual = s.periodicidade === "ANUAL";
      return {
        user_id: s.userId,
        plan: s.plan.nome,
        status: s.status === "ATIVA" ? "active" : s.status === "INADIMPLENTE" ? "past_due" : "canceled",
        // O contrato só conhece mês e ano: trimestre e semestre viram valor mensal.
        amount_cents: anual ? s.precoCentavos : Math.round(s.precoCentavos / MESES[s.periodicidade]),
        currency: "BRL",
        interval: anual ? "year" : "month",
        current_period_end: s.cicloFimEm?.toISOString() ?? null,
      };
    }),
  };
}

/** Assinaturas de ações já aceitas, até vencerem. */
const usadas = new Map<string, number>();

function conferirAssinatura(req: Request, chave: string, caminho: string, corpo: string) {
  const ts = req.headers.get("x-fuse-timestamp") ?? "";
  if (!/^\d{13}$/.test(ts) || Math.abs(Date.now() - Number(ts)) > JANELA_MS) {
    throw new ErroConector(401, "Assinatura expirada ou ausente.");
  }
  const esperada = Buffer.from(
    createHmac("sha256", chave).update(`${ts}\n${req.method}\n${caminho}\n${corpo}`).digest("hex"),
  );
  const recebida = Buffer.from(req.headers.get("x-fuse-signature") ?? "");
  if (esperada.length !== recebida.length || !timingSafeEqual(esperada, recebida)) {
    throw new ErroConector(401, "Assinatura inválida.");
  }
  // Ação vale uma vez: a mesma chamada, copiada, não repete. Leitura pode repetir. O painel assina cada chamada com a hora
  // em milissegundos, então tentar de novo gera outra assinatura.
  // ponytail: em memória, como o limite de tentativas; reiniciar o portal esquece no máximo os últimos minutos.
  if (req.method !== "POST") return;
  for (const [a, fim] of usadas) if (fim < Date.now()) usadas.delete(a);
  const assinatura = esperada.toString();
  if (usadas.has(assinatura)) throw new ErroConector(401, "Chamada repetida.");
  // O horário assinado pode estar até uma janela à frente: a lembrança dura até ele vencer.
  usadas.set(assinatura, Number(ts) + JANELA_MS);
}

async function rotear(req: Request): Promise<unknown> {
  const chave = process.env.FUSE_ADMIN_KEY ?? "";
  if (chave.length < 32) throw new ErroConector(404, "Não encontrado.");

  const url = new URL(req.url);
  const caminho = url.pathname.slice(url.pathname.indexOf(PREFIXO));
  const corpo = req.method === "POST" ? await req.text() : "";
  conferirAssinatura(req, chave, caminho + url.search, corpo);

  const rota = caminho.slice(PREFIXO.length);
  const q = url.searchParams;
  if (rota.startsWith("/internal/")) {
    const { rotearInterno, Recusa } = await import("./fuse-admin-interno");
    try {
      const r = await comoPainel(() => rotearInterno(req.method, rota.slice("/internal".length), q, corpo));
      if (!r) throw new ErroConector(503, "Nenhum admin ativo neste app.");
      return r.valor;
    } catch (e) {
      if (e instanceof Recusa) throw new ErroConector(e.status, e.message);
      throw e;
    }
  }
  if (req.method === "POST") {
    const acao = rota.match(/^\/users\/([^/]+)\/actions$/);
    if (acao) return agir(acao[1]!, corpo);
  } else {
    if (rota === "/capabilities") {
      return { version: "1", app: "funcode", features: ["health", "metrics", "users", "actions", "billing"] };
    }
    if (rota === "/health") return saude();
    if (rota === "/metrics/summary") return metricas(q);
    if (rota === "/users") return listar(q);
    if (rota === "/billing/subscriptions") return assinaturas(q);
    const um = rota.match(/^\/users\/([^/]+)$/);
    if (um) {
      const conta = await buscarConta(um[1]!);
      return { user: mapear(conta), extra: { papel: conta.papel } };
    }
  }
  throw new ErroConector(404, "Não encontrado.");
}

export async function tratarFuseAdmin(req: Request): Promise<Response> {
  try {
    const r = await rotear(req);
    return r instanceof Response ? r : Response.json(r);
  } catch (e) {
    if (e instanceof ErroConector) return Response.json({ error: e.message }, { status: e.status });
    console.error("fuse-admin:", e);
    return Response.json({ error: "Erro interno." }, { status: 500 });
  }
}
