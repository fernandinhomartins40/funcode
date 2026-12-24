import { prisma, type Payment, type Prisma, type PrismaClient } from "@funcode/db";
import { somarPeriodo } from "@/lib/assinaturas";
import { VERSAO_DO_TERMO } from "@/lib/termo";
import { criarAsaas, FalhaNoProvedor, type Asaas, type Cobranca } from "./asaas";
import { asaasFalso } from "./asaas-falso";
import { pagamento, urlDoAsaas, type ModoPagamento } from "./configuracao";
import { notificar } from "./notificacoes";
import { comAcesso } from "./painel";
import { colocarNaTurma, devolverVaga, esperarPago, reservarVaga, type Recusa } from "./vagas";

// Compra do curso. Não é "use server": quem chama já passou pela guarda, ou é o aviso do provedor.
// Regra central: só `conferirPagamento` muda a situação de uma cobrança, e só com o que o provedor
// responde quando perguntado. Nem o navegador nem o corpo do aviso decidem nada.

type Tx = Prisma.TransactionClient;
export type Provedor = { modo: Exclude<ModoPagamento, "desligado">; asaas: Asaas };
export type Forma = "PIX" | "CREDIT_CARD";

export const MINUTOS_DE_RESERVA = 60;
/** Cobrança que nasceu e não chegou ao provedor (o servidor caiu no meio). */
const ORFA_MS = 2 * 60_000;
const ESPERA_ENTRE_CONSULTAS_MS = 4_000;

/** O provedor do modo atual, ou nulo com a compra desligada. */
export function provedorAtual(banco: PrismaClient = prisma): Provedor | null {
  const { modo } = pagamento();
  if (modo === "simulado") return { modo, asaas: criarAsaas({ url: "https://asaas.invalid/v3", chave: "teste", buscar: asaasFalso(banco) }) };
  if (modo === "asaas") return { modo, asaas: criarAsaas({ url: urlDoAsaas(process.env.ASAAS_API_KEY)!, chave: process.env.ASAAS_API_KEY! }) };
  return null;
}

// ---------- Planos ----------

/** Valores de docs/NEGOCIO.md e da decisão D8. Valem só para criar o plano: depois disso, manda o banco. */
const PLANOS = {
  turma: { slug: "fun-code-turma", nome: "Fun Code presencial e online", precoCentavos: 175_000 },
  online: { slug: "fun-code-online", nome: "Fun Code só online", precoCentavos: 119_000 },
} as const;
export type TipoDePlano = keyof typeof PLANOS;

export async function planoDe(banco: PrismaClient, tipo: TipoDePlano) {
  const { slug, nome, precoCentavos } = PLANOS[tipo];
  const achar = () => banco.plan.findUnique({ where: { slug } });
  const atual = await achar();
  if (atual) return atual;
  const curso = await banco.course.findUniqueOrThrow({ where: { slug: "fun-code" } });
  try {
    return await banco.plan.create({ data: { slug, nome, precoCentavos, periodicidade: "UNICA", diasAcesso: 365, cursos: { create: { courseId: curso.id } } } });
  } catch (e) {
    // Duas pessoas abriram a tela juntas pela primeira vez.
    if ((e as { code?: string }).code === "P2002") return (await achar())!;
    throw e;
  }
}

// ---------- Comprar ----------

export type Pedido = { userId: string; tipo: TipoDePlano; cohortId: string | null; forma: Forma; cpf: string };
export type RetornoDaCompra = { ok: true; pagamentoId: string } | { ok: false; mensagem: string };

const RECUSA: Partial<Record<Recusa, string>> = {
  "nao-existe": "Esta turma não está mais com inscrições abertas.",
  encerrada: "Esta turma não recebe mais alunos.",
  lotada: "A turma lotou. Nada foi cobrado. Você pode entrar na lista de espera dela.",
  "tem-fila": "Há gente na lista de espera desta turma. Nada foi cobrado. Você pode entrar na lista também.",
};

const travarPessoa = (tx: Tx, id: string) => tx.$queryRaw`SELECT id FROM users WHERE id = ${id} FOR NO KEY UPDATE`;
const registrar = (tx: Tx, p: { id: string; provedor: string | null }, acao: string, resumo: string, ator?: { id: string; nome: string }) =>
  tx.adminAuditLog.create({
    data: { atorId: ator?.id ?? null, atorNome: ator?.nome ?? (p.provedor === "simulado" ? "Pagamento de teste" : "Asaas"), acao, entidade: "Payment", entidadeId: p.id, resumo },
  });
const amanha = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(Date.now() + 86_400_000));

async function soltarReserva(tx: Tx, inscricaoId: string | null) {
  if (inscricaoId) await tx.inscricao.updateMany({ where: { id: inscricaoId }, data: { reservaAte: null } });
}

/** A cobrança não chegou a existir para a pessoa: some da frente e devolve a vaga. */
async function desistir(banco: PrismaClient, p: { id: string; inscricaoId: string | null; provedor: string | null }) {
  await banco.$transaction(async (tx) => {
    const { count } = await tx.payment.updateMany({ where: { id: p.id, status: "PENDENTE", gatewayId: null }, data: { status: "CANCELADO" } });
    if (!count) return;
    await soltarReserva(tx, p.inscricaoId);
    await registrar(tx, p, "pagamento.falhou", "A cobrança não foi criada no provedor");
  });
}

/** Cria a cobrança. Quem já tem uma aberta volta para ela: dois cliques não viram duas cobranças. */
export async function comprar(banco: PrismaClient, provedor: Provedor, pedido: Pedido): Promise<RetornoDaCompra> {
  // Cobrança vencida ainda pode ser paga no banco: fecha antes de abrir outra.
  for (const velha of await banco.payment.findMany({ where: { userId: pedido.userId, provedor: provedor.modo, status: "ATRASADO", gatewayId: { not: null } } })) {
    if ((await cancelarCobranca(banco, provedor, velha.id)) === "PAGO") return { ok: true, pagamentoId: velha.id };
  }
  for (const orfa of await banco.payment.findMany({ where: { userId: pedido.userId, provedor: { not: null }, status: "PENDENTE", gatewayId: null, criadoEm: { lt: new Date(Date.now() - ORFA_MS) } } })) {
    await desistir(banco, orfa);
  }

  const plano = await planoDe(banco, pedido.tipo);
  if (!plano.ativo || plano.precoCentavos <= 0 || !plano.diasAcesso) return { ok: false, mensagem: "As inscrições nesta modalidade estão fechadas agora." };

  const aberto = await banco.$transaction(
    async (tx) => {
      await travarPessoa(tx, pedido.userId);
      const pessoa = await tx.user.findUniqueOrThrow({ where: { id: pedido.userId } });
      if (pessoa.papel !== "ALUNO" || pessoa.situacao !== "ATIVO") return { ok: false as const, mensagem: "A inscrição é só para contas de aluno ativas." };
      const pendente = await tx.payment.findFirst({ where: { userId: pessoa.id, provedor: provedor.modo, status: "PENDENTE" } });
      if (pendente) return { ok: true as const, pagamento: pendente, novo: false as const };
      if (await tx.user.count({ where: { id: pessoa.id, ...comAcesso() } })) return { ok: false as const, mensagem: "O seu acesso ao curso já está ativo. Nada foi cobrado." };

      const agora = new Date();
      const base = {
        userId: pessoa.id,
        nome: pessoa.nome,
        email: pessoa.email,
        telefone: pessoa.telefone,
        maioridadeConfirmadaEm: agora,
        aceiteEm: agora,
        aceiteVersao: VERSAO_DO_TERMO,
        modalidade: "ONLINE" as const,
      };
      let inscricao;
      if (pedido.cohortId) {
        const r = await reservarVaga(tx, pedido.cohortId, pessoa.id, base, new Date(agora.getTime() + MINUTOS_DE_RESERVA * 60_000));
        if (!r.ok) return { ok: false as const, mensagem: RECUSA[r.motivo]! };
        // O preço é o da turma escolhida. Pedir "online" com uma turma presencial não barateia nada.
        if ((r.inscricao.modalidade === "ONLINE") !== (pedido.tipo === "online")) throw new ModalidadeTrocada();
        inscricao = r.inscricao;
      } else if (pedido.tipo === "online") inscricao = await tx.inscricao.create({ data: base });
      else return { ok: false as const, mensagem: "Escolha a turma." };

      if (!pessoa.maioridadeConfirmadaEm) await tx.user.update({ where: { id: pessoa.id }, data: { maioridadeConfirmadaEm: agora } });
      const vence = amanha();
      const novo = await tx.payment.create({
        data: {
          userId: pessoa.id,
          inscricaoId: inscricao.id,
          descricao: plano.nome,
          valorCentavos: plano.precoCentavos,
          vencimentoEm: new Date(`${vence}T00:00:00Z`),
          formaPagamento: pedido.forma,
          provedor: provedor.modo,
        },
      });
      await registrar(tx, novo, "pagamento.criado", `${pessoa.nome}: ${plano.nome}`, pessoa);
      return { ok: true as const, pagamento: novo, novo: true as const, pessoa, vence };
    },
    { maxWait: 15_000, timeout: 15_000 },
  ).catch((e) => {
    if (e instanceof ModalidadeTrocada) return { ok: false as const, mensagem: "Esta turma não é da modalidade escolhida." };
    throw e;
  });
  if (!aberto.ok) return aberto;
  if (!aberto.novo) return { ok: true, pagamentoId: aberto.pagamento.id };

  const { pagamento: p, pessoa, vence } = aberto;
  let c;
  try {
    c = await provedor.asaas.cobrar({ nome: pessoa.nome, email: pessoa.email, cpf: pedido.cpf, valorCentavos: p.valorCentavos, forma: pedido.forma, vence, descricao: plano.nome, referencia: referencia(p.id) });
  } catch (e) {
    await desistir(banco, p);
    if (!(e instanceof FalhaNoProvedor)) throw e;
    return { ok: false, mensagem: e.tipo === "dados" ? "A empresa de pagamento recusou os dados. Confira o CPF e o seu nome no perfil." : "O pagamento está fora do ar no momento. Nada foi cobrado. Tente de novo em instantes." };
  }
  await banco.payment.update({ where: { id: p.id }, data: { gatewayId: c.id, situacaoProvedor: c.status, linkPagamento: c.link, pixCodigo: c.pix?.codigo, pixImagem: c.pix?.imagem } });
  return { ok: true, pagamentoId: p.id };
}
class ModalidadeTrocada extends Error {}

export const referencia = (pagamentoId: string) => `funcode:${pagamentoId}`;

// ---------- Conferir ----------

type Leitura = Payment["status"] | "manter";

/** O que cada situação do Asaas quer dizer aqui. Situação desconhecida nunca libera nada. */
export function lerSituacao(c: Pick<Cobranca, "status" | "apagada">): Leitura {
  switch (c.status) {
    case "RECEIVED":
    case "CONFIRMED":
      return "PAGO";
    case "REFUNDED":
      return "ESTORNADO";
    case "CHARGEBACK_REQUESTED":
    case "CHARGEBACK_DISPUTE":
    case "AWAITING_CHARGEBACK_REVERSAL":
      return "CONTESTADO";
    case "OVERDUE":
      return c.apagada ? "CANCELADO" : "ATRASADO";
    case "PENDING":
      return c.apagada ? "CANCELADO" : "PENDENTE";
    default:
      return "manter";
  }
}

/** Avisos chegam fora de ordem: a cobrança só anda para a frente. Contestação ganha volta a PAGO. */
const PODE_IR: Record<Payment["status"], Leitura[]> = {
  PENDENTE: ["ATRASADO", "CANCELADO", "PAGO", "ESTORNADO", "CONTESTADO"],
  ATRASADO: ["CANCELADO", "PAGO", "ESTORNADO", "CONTESTADO"],
  CANCELADO: ["PAGO", "ESTORNADO", "CONTESTADO"],
  PAGO: ["ESTORNADO", "CONTESTADO"],
  CONTESTADO: ["PAGO", "ESTORNADO"],
  ESTORNADO: [],
};

type Mudanca = { tipo: Payment["status"] | "problema"; lugar?: "turma" | "fila" | "online"; turma?: string | null };

function divergencia(p: Payment, c: Cobranca, leitura: Leitura): string | null {
  if (c.id !== p.gatewayId || c.referencia !== referencia(p.id)) return "referencia-divergente";
  if (leitura !== "PAGO") return null;
  if (c.moeda !== "BRL") return "moeda-divergente";
  return c.valorCentavos === p.valorCentavos ? null : "valor-divergente";
}

/** Libera o curso e o lugar na turma, na mesma transação que marca como pago. */
async function liberar(tx: Tx, p: Payment & { inscricao: { cohortId: string | null; modalidade: string } | null }): Promise<Mudanca & { dados: Prisma.PaymentUncheckedUpdateInput }> {
  const agora = new Date();
  // Duas cobranças pagas pela mesma pessoa: um acesso só, e a equipe devolve a outra.
  if (await tx.subscription.count({ where: { userId: p.userId, gatewayProvedor: p.provedor, status: { in: ["ATIVA", "SUSPENSA"] }, cicloFimEm: { gte: agora } } })) {
    await soltarReserva(tx, p.inscricaoId);
    return { tipo: "problema", dados: { problema: "pago-em-dobro" } };
  }
  const tipo: TipoDePlano = p.descricao === PLANOS.online.nome || p.inscricao?.modalidade === "ONLINE" ? "online" : "turma";
  const plano = await tx.plan.findUniqueOrThrow({ where: { slug: PLANOS[tipo].slug }, include: { cursos: true } });
  const acesso = await tx.subscription.create({
    data: {
      userId: p.userId,
      planId: plano.id,
      status: "ATIVA",
      precoCentavos: p.valorCentavos,
      periodicidade: "UNICA",
      inicioEm: agora,
      cicloFimEm: somarPeriodo(agora, "UNICA", plano.diasAcesso),
      gatewayProvedor: p.provedor,
      gatewayId: p.gatewayId,
    },
  });
  for (const { courseId } of plano.cursos) {
    await tx.enrollment.upsert({ where: { userId_courseId: { userId: p.userId, courseId } }, update: {}, create: { userId: p.userId, courseId } });
  }
  const dados = { subscriptionId: acesso.id, problema: null };
  const cohortId = p.inscricao?.cohortId;
  if (!cohortId || !p.inscricaoId) return { tipo: "PAGO", lugar: tipo === "online" ? "online" : "fila", dados };
  const turma = (await tx.cohort.findUnique({ where: { id: cohortId }, select: { nome: true } }))?.nome;
  const r = await colocarNaTurma(tx, cohortId, p.userId);
  if (r.ok || r.motivo === "ja-na-turma") {
    await soltarReserva(tx, p.inscricaoId);
    return { tipo: "PAGO", lugar: "turma", turma, dados };
  }
  // A reserva venceu e a última vaga foi para outra pessoa: o acesso vale e o lugar é o primeiro da fila.
  await esperarPago(tx, p.inscricaoId, p.userId, cohortId);
  return { tipo: "PAGO", lugar: "fila", turma, dados };
}

async function desfazer(tx: Tx, p: Payment) {
  if (!p.subscriptionId) return soltarReserva(tx, p.inscricaoId);
  // Pagou em dobro e a equipe devolveu a primeira: o acesso passa para a que ficou.
  const outra = await tx.payment.findFirst({ where: { userId: p.userId, provedor: p.provedor, status: "PAGO", problema: "pago-em-dobro", subscriptionId: null }, orderBy: { criadoEm: "asc" } });
  if (outra) {
    await tx.payment.update({ where: { id: outra.id }, data: { subscriptionId: p.subscriptionId, problema: null } });
    await tx.payment.update({ where: { id: p.id }, data: { subscriptionId: null } });
    await tx.subscription.updateMany({ where: { id: p.subscriptionId, status: "SUSPENSA" }, data: { status: "ATIVA" } });
    return;
  }
  await tx.subscription.update({ where: { id: p.subscriptionId }, data: { status: "EXPIRADA", canceladoEm: new Date() } });
  // Quem tem outro acesso (dado pela equipe, por exemplo) continua na turma.
  const outroAcesso = await tx.user.count({ where: { id: p.userId, ...comAcesso() } });
  if (p.inscricaoId && !outroAcesso) await devolverVaga(tx, p.inscricaoId, p.userId);
}

const RESUMO: Record<Mudanca["tipo"], [string, string]> = {
  PENDENTE: ["pagamento.criado", ""],
  PAGO: ["pagamento.confirmado", "pagamento confirmado e acesso de 1 ano liberado"],
  ATRASADO: ["pagamento.vencido", "cobrança venceu e a reserva acabou"],
  CANCELADO: ["pagamento.cancelado", "cobrança cancelada"],
  ESTORNADO: ["pagamento.estornado", "valor devolvido e acesso encerrado"],
  CONTESTADO: ["pagamento.contestado", "compra contestada e acesso parado"],
  problema: ["pagamento.problema", "precisa da equipe"],
};
const LUGAR = { turma: "entrou na turma", fila: "sem vaga, foi para a frente da fila", online: "só online" };

function aplicar(banco: PrismaClient, pagamentoId: string, c: Cobranca) {
  return banco.$transaction(
    async (tx): Promise<{ status: Payment["status"]; userId: string; mudanca: Mudanca | null }> => {
      // Avisos iguais esperam aqui e, na vez deles, já encontram a cobrança mudada.
      await tx.$queryRaw`SELECT id FROM payments WHERE id = ${pagamentoId} FOR UPDATE`;
      const p = await tx.payment.findUniqueOrThrow({ where: { id: pagamentoId }, include: { inscricao: true, user: { select: { nome: true } } } });
      await travarPessoa(tx, p.userId);
      const nada = { status: p.status, userId: p.userId, mudanca: null };
      await tx.payment.update({ where: { id: p.id }, data: { situacaoProvedor: c.status.slice(0, 60), conferidoEm: new Date() } });

      const leitura = lerSituacao(c);
      const anotar = (m: Mudanca, detalhe = "") => registrar(tx, p, RESUMO[m.tipo][0], `${p.user.nome}: ${RESUMO[m.tipo][1]}${detalhe}`);
      const erro = divergencia(p, c, leitura);
      if (erro) {
        if (p.problema === erro) return nada;
        await tx.payment.update({ where: { id: p.id }, data: { problema: erro } });
        await anotar({ tipo: "problema" }, ` (${erro})`);
        return { ...nada, mudanca: { tipo: "problema" } };
      }
      if (leitura === "manter" || !PODE_IR[p.status].includes(leitura)) return nada;

      let mudanca: Mudanca = { tipo: leitura as Payment["status"] };
      let dados: Prisma.PaymentUncheckedUpdateInput = {};
      if (leitura === "PAGO" && p.subscriptionId) {
        // Contestação encerrada a favor da escola: volta o mesmo acesso, com o mesmo prazo.
        await tx.subscription.updateMany({ where: { id: p.subscriptionId, status: "SUSPENSA" }, data: { status: "ATIVA" } });
        mudanca.lugar = "online";
      } else if (leitura === "PAGO") {
        ({ dados, ...mudanca } = await liberar(tx, p));
        dados = { ...dados, pagoEm: p.pagoEm ?? new Date() };
      } else if (leitura === "ESTORNADO") {
        await desfazer(tx, p);
        dados = { estornadoEm: new Date(), problema: null };
      } else if (leitura === "CONTESTADO") {
        if (p.subscriptionId) await tx.subscription.updateMany({ where: { id: p.subscriptionId, status: "ATIVA" }, data: { status: "SUSPENSA" } });
      } else await soltarReserva(tx, p.inscricaoId);

      await tx.payment.update({ where: { id: p.id }, data: { status: leitura as Payment["status"], ...dados } });
      await anotar(mudanca, mudanca.tipo === "problema" ? ` (${String(dados.problema)})` : mudanca.lugar ? `, ${LUGAR[mudanca.lugar]}` : "");
      return { status: leitura as Payment["status"], userId: p.userId, mudanca };
    },
    { maxWait: 20_000, timeout: 20_000 },
  );
}

/** Pergunta ao provedor e aplica a resposta. Sem `forcar`, no máximo uma pergunta a cada 4 segundos por cobrança. */
export async function conferirPagamento(banco: PrismaClient, provedor: Provedor, pagamentoId: string, { forcar = false } = {}): Promise<Payment["status"] | null> {
  const agora = new Date();
  const vez: Prisma.PaymentWhereInput = forcar ? {} : { OR: [{ conferidoEm: null }, { conferidoEm: { lt: new Date(agora.getTime() - ESPERA_ENTRE_CONSULTAS_MS) } }] };
  // Cobrança de teste nunca é conferida no Asaas de verdade, nem o contrário.
  const { count } = await banco.payment.updateMany({ where: { id: pagamentoId, provedor: provedor.modo, gatewayId: { not: null }, ...vez }, data: { conferidoEm: agora } });
  const p = await banco.payment.findUnique({ where: { id: pagamentoId }, select: { gatewayId: true, status: true } });
  if (!p) return null;
  if (!count) return p.status;
  const r = await aplicar(banco, pagamentoId, await provedor.asaas.consultar(p.gatewayId!));
  if (r.mudanca) await avisar(banco, r.userId, pagamentoId, r.mudanca);
  return r.status;
}

/** Fecha a cobrança no provedor. Se ela já foi paga, o provedor recusa e a conferência mostra o pagamento. */
export async function cancelarCobranca(banco: PrismaClient, provedor: Provedor, pagamentoId: string): Promise<Payment["status"] | null> {
  const p = await banco.payment.findFirst({ where: { id: pagamentoId, provedor: provedor.modo, status: { in: ["PENDENTE", "ATRASADO"] }, gatewayId: { not: null } } });
  if (p) {
    try {
      await provedor.asaas.apagar(p.gatewayId!);
    } catch (e) {
      if (!(e instanceof FalhaNoProvedor) || e.tipo !== "dados") throw e;
    }
  }
  return conferirPagamento(banco, provedor, pagamentoId, { forcar: true });
}

/** Rede de segurança para aviso que não chegou: quem pagou e fechou a página recebe o acesso assim mesmo. */
export async function conferirPendentes(banco: PrismaClient, provedor: Provedor): Promise<void> {
  const abertas = await banco.payment.findMany({
    where: { provedor: provedor.modo, status: { in: ["PENDENTE", "ATRASADO"] }, criadoEm: { gt: new Date(Date.now() - 35 * 86_400_000) } },
    select: { id: true, gatewayId: true, criadoEm: true, inscricaoId: true, provedor: true },
  });
  for (const p of abertas) {
    try {
      if (p.gatewayId) await conferirPagamento(banco, provedor, p.id);
      else if (p.criadoEm.getTime() < Date.now() - ORFA_MS) await desistir(banco, p);
    } catch (e) {
      console.error("Cobrança não conferida:", e instanceof Error ? e.message : "erro");
    }
  }
}

async function avisar(banco: PrismaClient, userId: string, pagamentoId: string, m: Mudanca) {
  const link = `/app/inscricao/${pagamentoId}`;
  const aluno: Partial<Record<Mudanca["tipo"], [string, string]>> = {
    PAGO: [
      m.lugar === "fila" ? "Pagamento confirmado: falta a vaga na turma" : "Pagamento confirmado",
      m.lugar === "fila"
        ? `Seu acesso ao curso vale por 1 ano e já está aberto. A turma ${m.turma ?? "escolhida"} lotou antes da confirmação: você está na frente da lista de espera, e a equipe já foi avisada.`
        : m.lugar === "turma"
          ? `Seu acesso ao curso vale por 1 ano e você está na turma ${m.turma}. As datas estão na tela Turma.`
          : "Seu acesso ao curso está aberto.",
    ],
    ESTORNADO: ["Pagamento devolvido", "O valor da inscrição foi devolvido e o acesso foi encerrado. Seu progresso continua guardado."],
    CONTESTADO: ["Compra contestada", "A compra foi contestada no cartão. O acesso fica parado até a decisão. Fale com a equipe se não foi você."],
    ATRASADO: ["A cobrança venceu", "O pagamento não foi confirmado a tempo e a vaga foi solta. Você pode fazer a inscrição de novo."],
  };
  const texto = aluno[m.tipo];
  if (texto) await notificar({ userId, assunto: "pagamento", titulo: texto[0], corpo: texto[1], link, porEmail: true, autorNome: "Equipe Fun Code" });
  if (m.tipo !== "problema" && m.tipo !== "CONTESTADO" && m.lugar !== "fila") return;
  const equipe = await banco.user.findMany({ where: { papel: "ADMIN", situacao: "ATIVO" }, select: { id: true } });
  for (const { id } of equipe) {
    await notificar({
      userId: id,
      assunto: "pagamento.equipe",
      titulo: m.lugar === "fila" ? "Aluno pagou e está sem vaga" : "Pagamento precisa da equipe",
      corpo: m.lugar === "fila" ? `Turma ${m.turma ?? "não encontrada"}. Abra uma vaga e chame da fila, ou combine outra turma.` : "Há uma cobrança contestada, em dobro ou com dados diferentes do pedido.",
      link: `/admin/inscricoes/${pagamentoId}`,
    });
  }
}
