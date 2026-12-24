import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { lerCpf } from "@/lib/cpf";
import { paraCentavos, reais } from "@/lib/dinheiro";
import { VERSAO_DO_TERMO } from "@/lib/termo";
import { criarAsaas, FalhaNoProvedor } from "@/server/asaas";
import { FRASE_DE_LIBERACAO, pagamento, urlDoAsaas } from "@/server/configuracao";
import { formularios, navegadorDe, subirAmbiente } from "./ambiente";
import { tentativas } from "./sem-rede.mjs";

const CPF = "52998224725"; // CPF de exemplo, usado em documentação.
const SENHA = "senha-de-teste-123";
const TOKEN = randomBytes(24).toString("hex");
const CHAVE_FALSA = "$aact_prod_" + "x".repeat(40);

let amb: Awaited<ReturnType<typeof subirAmbiente>>;
let banco: PrismaClient;
let compras: typeof import("@/server/compras");
let falso: typeof import("@/server/asaas-falso");
let vagas: typeof import("@/server/vagas");
let provedor: import("@/server/compras").Provedor;
let admin: ReturnType<typeof navegadorDe>;
let senhaHash = "";
let cursoId = "";
let serie = 0;
/** O formulário de inscrição como o navegador o recebe, para mandar também a portais com a compra desligada. */
let formularioCapturado: Awaited<ReturnType<typeof formularios>>[number];

beforeAll(async () => {
  amb = await subirAmbiente({ PAGAMENTO: "simulado", ASAAS_WEBHOOK_TOKEN: TOKEN });
  // As funções do servidor usam o banco do portal: o endereço precisa existir antes de importar.
  process.env.DATABASE_URL = amb.env.DATABASE_URL;
  compras = await import("@/server/compras");
  falso = await import("@/server/asaas-falso");
  vagas = await import("@/server/vagas");
  banco = new PrismaClient({ datasourceUrl: `${amb.env.DATABASE_URL}?connection_limit=20&pool_timeout=30` });
  provedor = { modo: "simulado", asaas: criarAsaas({ url: "https://asaas.invalid/v3", chave: "teste", buscar: falso.asaasFalso(banco) }) };
  cursoId = (await banco.course.findUniqueOrThrow({ where: { slug: "fun-code" } })).id;
  admin = navegadorDe(amb.url, "admin");
  expect(await admin.entrar(amb.admin.email, amb.admin.senha)).toBe(true);
  await navegadorDe(amb.url, "molde").json("/api/cadastro", { nome: "Molde", email: "molde@exemplo.test", senha: SENHA, confirmarSenha: SENHA, maior: true });
  senhaHash = (await banco.user.findUniqueOrThrow({ where: { email: "molde@exemplo.test" } })).senhaHash;
});
afterAll(async () => {
  await banco?.$disconnect();
  await (await import("@funcode/db")).prisma.$disconnect();
  await amb?.parar();
});

const pessoa = (nome = "Aluna") => banco.user.create({ data: { nome: `${nome} ${++serie}`, email: `c${serie}@exemplo.test`, senhaHash } });
const turma = (mais: object = {}) =>
  banco.cohort.create({ data: { nome: `Turma P${++serie}`, courseId: cursoId, situacao: "INSCRICOES_ABERTAS", modalidade: "PRESENCIAL", cidade: "Palmital", uf: "SP", local: "Sala", vagas: 5, ...mais } as never });
async function logado(email: string) {
  const n = navegadorDe(amb.url, email);
  expect(await n.entrar(email, SENHA)).toBe(true);
  return n;
}
const pedir = (userId: string, cohortId: string | null, mais: object = {}) =>
  compras.comprar(banco, provedor, { userId, tipo: cohortId ? "turma" : "online", cohortId, forma: "PIX", cpf: CPF, ...mais });
async function comprado(userId: string, cohortId: string | null) {
  const r = await pedir(userId, cohortId);
  if (!r.ok) throw new Error(r.mensagem);
  return ler(r.pagamentoId);
}
const ler = (id: string) => banco.payment.findUniqueOrThrow({ where: { id }, include: { inscricao: true, assinatura: true } });
const noAsaas = (p: { gatewayId: string | null }, mudanca: object) => falso.mudarNoFalso(banco, p.gatewayId!, mudanca as Record<string, unknown>);
const avisar = (id: string | null, { token = TOKEN, event = "PAYMENT_RECEIVED", mais = {} }: { token?: string | null; event?: string; mais?: object } = {}) =>
  fetch(`${amb.url}/api/pagamentos/aviso`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token !== null && { "asaas-access-token": token }) },
    body: JSON.stringify({ id: `evt_${++serie}`, event, payment: { object: "payment", id, status: "RECEIVED", ...mais } }),
  });
const acessos = (userId: string) => banco.subscription.count({ where: { userId, status: "ATIVA" } });
const naTurma = (cohortId: string, userId?: string) => banco.cohortMember.count({ where: { cohortId, ...(userId && { userId }) } });
const registros = (id: string, acao: string) => banco.adminAuditLog.count({ where: { entidadeId: id, acao } });

const CAMPOS = { modalidade: "online", cohortId: "", forma: "PIX", cpf: "529.982.247-25", maior: "on", aceite: "on" };
async function formularioDe(n: ReturnType<typeof navegadorDe>) {
  const f = (await formularios(n, "/app/inscricao")).find((x) => x.tem("versao"))!;
  expect(f).toBeTruthy();
  formularioCapturado = f;
  return f;
}

describe("chave de ambiente", () => {
  const url = "http://localhost:3000";
  const cheia = { PUBLIC_APP_URL: "https://app.funcode.com.br", PAGAMENTO: "asaas", ASAAS_API_KEY: CHAVE_FALSA, PAGAMENTO_LIBERADO: FRASE_DE_LIBERACAO, ASAAS_WEBHOOK_TOKEN: TOKEN };
  const modo = (env: object) => pagamento(env as NodeJS.ProcessEnv).modo;

  test("sem nada, ou com valor desconhecido, fica desligado", () => {
    for (const PAGAMENTO of [undefined, "", "desligado", "sim", "ASAAS", "true"]) expect(modo({ PUBLIC_APP_URL: url, PAGAMENTO })).toBe("desligado");
  });
  test("simulado é recusado no endereço de produção e quando o endereço falta", () => {
    expect(modo({ PUBLIC_APP_URL: url, PAGAMENTO: "simulado" })).toBe("simulado");
    for (const PUBLIC_APP_URL of ["https://app.funcode.com.br", "https://APP.FUNCODE.COM.BR/", "https://app.funcode.com.br./", "https://app.funcode.com.br:443", "https://funcode.com.br", "https://x.funcode.com.br", "", "app.funcode.com.br", undefined]) {
      expect(pagamento({ PUBLIC_APP_URL, PAGAMENTO: "simulado" } as never), String(PUBLIC_APP_URL)).toMatchObject({ modo: "desligado", impedimento: expect.any(String) });
    }
  });
  test("asaas só com chave, frase de liberação e token do aviso", () => {
    expect(modo(cheia)).toBe("asaas");
    for (const falta of [{ ASAAS_API_KEY: "" }, { ASAAS_API_KEY: "qualquer-coisa-bem-comprida-aqui-dentro" }, { PAGAMENTO_LIBERADO: "" }, { PAGAMENTO_LIBERADO: "sim" }, { ASAAS_WEBHOOK_TOKEN: "curto" }]) {
      expect(pagamento({ ...cheia, ...falta } as never), JSON.stringify(falta)).toMatchObject({ modo: "desligado", impedimento: expect.any(String) });
    }
    expect(urlDoAsaas("$aact_hmlg_" + "x".repeat(40))).toBe("https://api-sandbox.asaas.com/v3");
    expect(urlDoAsaas(CHAVE_FALSA)).toBe("https://api.asaas.com/v3");
  });
});

describe("contas e formato", () => {
  test("CPF, dinheiro e versão do aceite", () => {
    expect(lerCpf("529.982.247-25")).toBe(CPF);
    for (const ruim of ["529.982.247-26", "111.111.111-11", "123", "", "52998224725a"]) expect(lerCpf(ruim)).toBeNull();
    expect([paraCentavos(1750), paraCentavos(19.9), paraCentavos("1750"), paraCentavos(NaN), paraCentavos(10.001)]).toEqual([175000, 1990, null, null, null]);
    expect(reais(175000).replace(/\s/g, " ")).toBe("R$ 1.750");
    expect(VERSAO_DO_TERMO).toMatch(/^2026-12-[0-9a-f]{10}$/);
  });

  test("o que vai para o Asaas segue a documentação, e o erro não conta a chave nem o CPF", async () => {
    const pedidos: { url: string; init: RequestInit }[] = [];
    const buscar = async (url: string, init: RequestInit) => {
      pedidos.push({ url, init });
      return falso.asaasFalso(banco)(url, init);
    };
    const asaas = criarAsaas({ url: "https://api.asaas.com/v3", chave: CHAVE_FALSA, buscar });
    const c = await asaas.cobrar({ nome: "Ana", email: "ana@exemplo.test", cpf: CPF, valorCentavos: 175000, forma: "PIX", vence: "2030-01-02", descricao: "Curso", referencia: "funcode:x" });
    expect(c).toMatchObject({ status: "PENDING", valorCentavos: 175000, moeda: "BRL", referencia: "funcode:x", apagada: false });
    expect(pedidos.map((p) => `${p.init.method} ${p.url.replace(c.id, "ID")}`)).toEqual(["POST https://api.asaas.com/v3/customers", "POST https://api.asaas.com/v3/payments", "GET https://api.asaas.com/v3/payments/ID/pixQrCode"]);
    expect(JSON.parse(String(pedidos[1]!.init.body))).toMatchObject({ billingType: "PIX", value: 1750, dueDate: "2030-01-02", externalReference: "funcode:x" });
    expect(pedidos[1]!.init.headers).toMatchObject({ access_token: CHAVE_FALSA });

    const quebrado = criarAsaas({ url: "https://api.asaas.com/v3", chave: CHAVE_FALSA, buscar: async () => { throw new Error(`falhou com ${CHAVE_FALSA} ${CPF}`); } });
    const e = await quebrado.consultar("pay_1").catch((x) => x);
    expect(e).toBeInstanceOf(FalhaNoProvedor);
    expect(String(e.message) + JSON.stringify(e)).not.toMatch(/aact|52998224725/);
  });

  test("situação desconhecida nunca vira pagamento", () => {
    const s = (status: string, apagada = false) => compras.lerSituacao({ status, apagada });
    expect(["RECEIVED", "CONFIRMED"].map((x) => s(x))).toEqual(["PAGO", "PAGO"]);
    expect(["", "PAID", "AWAITING_RISK_ANALYSIS", "RECEIVED_IN_CASH", "REFUND_REQUESTED", "received"].map((x) => s(x))).toEqual(Array(6).fill("manter"));
    expect([s("PENDING"), s("PENDING", true), s("OVERDUE"), s("REFUNDED"), s("CHARGEBACK_DISPUTE")]).toEqual(["PENDENTE", "CANCELADO", "ATRASADO", "ESTORNADO", "CONTESTADO"]);
  });
});

describe("inscrição pela tela", () => {
  test("preço adulterado não muda nada: vale o do banco", async () => {
    const eu = await pessoa();
    const n = await logado(eu.email);
    const f = await formularioDe(n);
    const r = await f.enviar(n, { ...CAMPOS, valor: "1", preco: "1", precoCentavos: "1", valorCentavos: "1", value: "1", planId: "x", status: "PAGO" });
    const p = await banco.payment.findFirstOrThrow({ where: { userId: eu.id }, include: { inscricao: true } });
    expect(r.headers.get("location")).toBe(`/app/inscricao/${p.id}`);
    expect(p).toMatchObject({ valorCentavos: 119000, status: "PENDENTE", provedor: "simulado" });
    expect(await provedor.asaas.consultar(p.gatewayId!)).toMatchObject({ valorCentavos: 119000 });
    expect(p.inscricao).toMatchObject({ aceiteVersao: VERSAO_DO_TERMO, modalidade: "ONLINE", listaDeEspera: false });
    expect(Date.now() - p.inscricao!.aceiteEm.getTime()).toBeLessThan(60_000);
    expect(Date.now() - p.inscricao!.maioridadeConfirmadaEm.getTime()).toBeLessThan(60_000);
    expect(await acessos(eu.id)).toBe(0);

    const html = await (await n.pedir(`/app/inscricao/${p.id}`)).text();
    expect(html).toContain("Ambiente de teste. Nada é cobrado.");
    expect(html).toContain("NAO-E-UM-PIX");
    expect(html).toContain("data:image/png;base64,");
    // Voltar à inscrição leva para o pedido aberto.
    expect(await n.vai("/app/inscricao")).toBe(`/app/inscricao/${p.id}`);
  });

  test("o preço muda pelo plano do banco, e não mexe no pedido já feito", async () => {
    const t = await turma();
    const [a, b] = [await pessoa(), await pessoa()];
    const antes = await comprado(a.id, t.id);
    expect(antes.valorCentavos).toBe(175000);
    await banco.plan.update({ where: { slug: "fun-code-turma" }, data: { precoCentavos: 160000 } });
    expect((await comprado(b.id, t.id)).valorCentavos).toBe(160000);
    expect((await ler(antes.id)).valorCentavos).toBe(175000);
    await banco.plan.update({ where: { slug: "fun-code-turma" }, data: { precoCentavos: 175000, ativo: false } });
    expect((await pedir((await pessoa()).id, t.id)).ok).toBe(false);
    await banco.plan.update({ where: { slug: "fun-code-turma" }, data: { ativo: true } });
  });

  test("menor de 18, sem aceite, texto velho, CPF errado ou turma de outra modalidade: recusa sem gravar nada", async () => {
    const eu = await pessoa();
    const n = await logado(eu.email);
    const f = await formularioDe(n);
    const t = await turma();
    const casos: [Record<string, string>, string][] = [
      [{ maior: "" }, "18 anos ou mais"],
      [{ aceite: "" }, "aceite as condições"],
      [{ versao: "2020-01-01" }, "As condições mudaram"],
      [{ cpf: "529.982.247-26" }, "Confira o CPF"],
      [{ modalidade: "turma" }, "Escolha a turma"],
      [{ modalidade: "gratis" }, "Escolha como você quer estudar"],
      [{ forma: "DINHEIRO" }, "Escolha Pix ou cartão"],
      // Turma presencial pelo preço do online.
      [{ modalidade: "online", cohortId: t.id }, "não é da modalidade escolhida"],
      [{ modalidade: "turma", cohortId: "nao-existe" }, "não está mais com inscrições abertas"],
    ];
    for (const [mudanca, texto] of casos) {
      const html = await (await f.enviar(n, { ...CAMPOS, ...mudanca })).text();
      expect(html, JSON.stringify(mudanca)).toContain(texto);
    }
    expect(await banco.payment.count({ where: { userId: eu.id } })).toBe(0);
    expect(await banco.inscricao.count({ where: { userId: eu.id } })).toBe(0);
  });

  test("cidade sem turma e turma cheia: lista de espera, sem matrícula nem cobrança", async () => {
    const eu = await pessoa();
    const n = await logado(eu.email);
    const cidade = (await formularios(n, "/app/inscricao")).find((f) => f.html.includes('name="cidade"'))!;
    await cidade.enviar(n, { cidade: "Tarumã", uf: "SP", maior: "on" });
    expect(await banco.inscricao.findFirstOrThrow({ where: { userId: eu.id } })).toMatchObject({ listaDeEspera: true, cidade: "Tarumã", reservaAte: null });

    const t = await turma({ vagas: 1 });
    await vagas.colocarNaTurma(banco, t.id, (await pessoa()).id);
    const f = await formularioDe(n);
    expect(await (await f.enviar(n, { ...CAMPOS, modalidade: "turma", cohortId: t.id })).text()).toContain("A turma lotou. Nada foi cobrado.");
    const fila = (await formularios(n, "/app/inscricao")).find((x) => x.tem("cohortId", t.id))!;
    await fila.enviar(n, { maior: "on" });
    expect(await banco.inscricao.count({ where: { userId: eu.id, fila: t.id, listaDeEspera: true } })).toBe(1);
    expect(await banco.payment.count({ where: { userId: eu.id } })).toBe(0);
    expect(await naTurma(t.id, eu.id)).toBe(0);

    // Abriu vaga, mas há gente esperando: quem chega depois não compra na frente.
    await banco.cohort.update({ where: { id: t.id }, data: { vagas: 2 } });
    const outra = await pessoa();
    expect(await pedir(outra.id, t.id)).toMatchObject({ ok: false, mensagem: expect.stringContaining("lista de espera") });
    expect(await banco.payment.count({ where: { userId: outra.id } })).toBe(0);
  });

  test("um aluno não vê, não acompanha, não cancela nem simula o pagamento de outro", async () => {
    const [dona, curioso] = [await pessoa("Dona"), await pessoa("Curioso")];
    const p = await comprado(dona.id, null);
    const [nd, nc] = [await logado(dona.email), await logado(curioso.email)];
    const rota = `/app/inscricao/${p.id}`;
    expect(await nd.vai(rota)).toBe("200");
    expect(await nd.vai(`/app/inscricao/cartao-de-teste/${p.gatewayId}`)).toBe("200");
    for (const headers of [{}, { RSC: "1" }] as Record<string, string>[]) {
      const r = await nc.pedir(rota, { headers });
      const corpo = await r.text();
      for (const segredo of [dona.nome, dona.email, p.pixCodigo!, p.gatewayId!]) expect(corpo).not.toContain(segredo);
    }
    expect(await nc.vai(rota)).toBe("404");
    expect(await nc.vai(`/app/inscricao/cartao-de-teste/${p.gatewayId}`)).toBe("404");
    expect(await navegadorDe(amb.url, "anon").vai(rota)).toContain("/entrar");
    for (const lugar of [`/admin/inscricoes`, `/admin/inscricoes/${p.id}`]) expect(await nc.vai(lugar)).toContain("sem-permissao");
    // Os formulários da dona, enviados por outra conta, não mudam nada.
    const doPedido = (await formularios(nd, rota)).filter((f) => f.tem("id", p.id));
    expect(doPedido.length).toBeGreaterThanOrEqual(3);
    for (const f of doPedido) await f.enviar(nc);
    expect((await ler(p.id)).status).toBe("PENDENTE");
    // E enviados por ela, funcionam.
    await doPedido.find((f) => f.tem("passo", "pagar"))!.enviar(nd);
    expect((await ler(p.id)).status).toBe("PAGO");
    expect(await (await nd.pedir(rota)).text()).toContain("Tudo certo");
  });

  test("dois cliques ao mesmo tempo: uma cobrança só", async () => {
    const eu = await pessoa();
    const t = await turma();
    const r = await Promise.all(Array.from({ length: 5 }, () => pedir(eu.id, t.id)));
    expect(new Set(r.map((x) => (x.ok ? x.pagamentoId : x.mensagem))).size).toBe(1);
    expect(await banco.payment.count({ where: { userId: eu.id } })).toBe(1);
    expect(await banco.inscricao.count({ where: { userId: eu.id } })).toBe(1);
  });

  test("provedor fora do ar: nada fica preso e a vaga volta", async () => {
    const t = await turma({ vagas: 1 });
    const eu = await pessoa();
    const fora = { modo: "simulado" as const, asaas: criarAsaas({ url: "https://asaas.invalid/v3", chave: "x", buscar: async () => new Response("{}", { status: 500 }) }) };
    expect(await compras.comprar(banco, fora, { userId: eu.id, tipo: "turma", cohortId: t.id, forma: "PIX", cpf: CPF })).toMatchObject({ ok: false, mensagem: expect.stringContaining("fora do ar") });
    expect(await banco.payment.findFirstOrThrow({ where: { userId: eu.id } })).toMatchObject({ status: "CANCELADO", gatewayId: null });
    expect((await pedir((await pessoa()).id, t.id)).ok).toBe(true);
  });
});

describe("aviso do provedor", () => {
  test("sem token, com token errado ou parecido: recusado, e nada muda", async () => {
    const p = await comprado((await pessoa()).id, null);
    await noAsaas(p, { status: "RECEIVED" });
    for (const token of [null, "", "x", TOKEN.slice(0, -1), TOKEN + "0", TOKEN.toUpperCase() + "Z"]) expect((await avisar(p.gatewayId, { token })).status).toBe(401);
    expect((await ler(p.id)).status).toBe("PENDENTE");
  });

  test("aviso com token certo que mente sobre o pagamento não libera: o provedor é quem diz", async () => {
    const eu = await pessoa();
    const p = await comprado(eu.id, null);
    const r = await avisar(p.gatewayId, { event: "PAYMENT_CONFIRMED", mais: { status: "CONFIRMED", value: 1190, externalReference: `funcode:${p.id}` } });
    expect(r.status).toBe(200);
    expect((await ler(p.id)).status).toBe("PENDENTE");
    expect(await acessos(eu.id)).toBe(0);
  });

  test("corpo estranho ou cobrança de outro sistema: responde sem mexer em nada", async () => {
    const antes = await banco.payment.count({ where: { status: "PAGO" } });
    for (const id of ["pay_desconhecida", null, "../customers"]) expect((await avisar(id)).status).toBe(200);
    for (const body of ["", "[]", "nada", '{"payment":{"id":{"not":""}}}']) {
      expect((await fetch(`${amb.url}/api/pagamentos/aviso`, { method: "POST", headers: { "asaas-access-token": TOKEN }, body })).status).toBe(200);
    }
    expect(await banco.payment.count({ where: { status: "PAGO" } })).toBe(antes);
  });

  test("dez avisos iguais ao mesmo tempo e mais três depois: um pagamento, um acesso de 1 ano, um lugar", async () => {
    for (let rodada = 0; rodada < 5; rodada++) {
      const eu = await pessoa();
      const t = await turma({ vagas: 1 });
      const p = await comprado(eu.id, t.id);
      await noAsaas(p, { status: "RECEIVED" });
      const r = await Promise.all(Array.from({ length: 10 }, () => avisar(p.gatewayId)));
      expect(r.map((x) => x.status)).toEqual(Array(10).fill(200));
      for (let i = 0; i < 3; i++) await avisar(p.gatewayId);
      const depois = await ler(p.id);
      expect(depois).toMatchObject({ status: "PAGO", problema: null, assinatura: { status: "ATIVA", precoCentavos: 175000, gatewayProvedor: "simulado" } });
      expect(Math.round((depois.assinatura!.cicloFimEm!.getTime() - Date.now()) / 86_400_000)).toBe(365);
      expect(await banco.subscription.count({ where: { userId: eu.id } })).toBe(1);
      expect(await naTurma(t.id)).toBe(1);
      expect(await registros(p.id, "pagamento.confirmado")).toBe(1);
      expect(await banco.notification.count({ where: { userId: eu.id, assunto: "pagamento" } })).toBe(1);
    }
  });

  test("fora de ordem: vencido depois de pago não tira o acesso; pago depois de vencido libera", async () => {
    const eu = await pessoa();
    const p = await comprado(eu.id, null);
    await noAsaas(p, { status: "CONFIRMED" });
    await avisar(p.gatewayId);
    // Uma leitura velha que chega atrasada.
    await noAsaas(p, { status: "OVERDUE" });
    await avisar(p.gatewayId, { event: "PAYMENT_OVERDUE" });
    await noAsaas(p, { status: "PENDING" });
    await avisar(p.gatewayId, { event: "PAYMENT_CREATED" });
    expect((await ler(p.id)).status).toBe("PAGO");
    expect(await acessos(eu.id)).toBe(1);

    const outro = await pessoa();
    const q = await comprado(outro.id, null);
    await noAsaas(q, { status: "OVERDUE" });
    await avisar(q.gatewayId, { event: "PAYMENT_OVERDUE" });
    expect((await ler(q.id)).status).toBe("ATRASADO");
    await noAsaas(q, { status: "RECEIVED" });
    await avisar(q.gatewayId);
    expect((await ler(q.id)).status).toBe("PAGO");
    expect(await acessos(outro.id)).toBe(1);
  });

  test("valor, moeda ou referência diferentes: não libera, marca e avisa a equipe uma vez", async () => {
    const casos = [
      [{ value: 1 }, "valor-divergente"],
      [{ value: 1189.99 }, "valor-divergente"],
      [{ value: "1190" }, "valor-divergente"],
      [{ currency: "USD" }, "moeda-divergente"],
      [{ externalReference: "funcode:outro" }, "referencia-divergente"],
      [{ externalReference: null }, "referencia-divergente"],
    ] as const;
    for (const [mudanca, problema] of casos) {
      const eu = await pessoa();
      const p = await comprado(eu.id, null);
      await noAsaas(p, { status: "RECEIVED", ...mudanca });
      await avisar(p.gatewayId);
      await avisar(p.gatewayId);
      expect(await ler(p.id), problema).toMatchObject({ status: "PENDENTE", problema, subscriptionId: null });
      expect(await acessos(eu.id)).toBe(0);
      expect(await banco.notification.count({ where: { assunto: "pagamento.equipe", link: `/admin/inscricoes/${p.id}` } })).toBe(1);
    }
    // Corrigido no provedor, libera e a marca some.
    const p = await banco.payment.findFirstOrThrow({ where: { problema: "moeda-divergente" } });
    await noAsaas(p, { currency: "BRL" });
    await avisar(p.gatewayId);
    expect(await ler(p.id)).toMatchObject({ status: "PAGO", problema: null });
  });

  test("fechou a página e o aviso não chegou: a conferência periódica libera", async () => {
    const eu = await pessoa();
    const p = await comprado(eu.id, null);
    await noAsaas(p, { status: "RECEIVED" });
    await compras.conferirPendentes(banco, provedor);
    expect((await ler(p.id)).status).toBe("PAGO");
    expect(await acessos(eu.id)).toBe(1);
  });

  test("cobrança de teste nunca é conferida no Asaas de verdade", async () => {
    const p = await comprado((await pessoa()).id, null);
    let chamou = 0;
    const real = { modo: "asaas" as const, asaas: criarAsaas({ url: "https://api.asaas.com/v3", chave: CHAVE_FALSA, buscar: async () => (chamou++, Response.json({})) }) };
    expect(await compras.conferirPagamento(banco, real, p.id, { forcar: true })).toBe("PENDENTE");
    expect(chamou).toBe(0);
  });
});

describe("vaga e dinheiro", () => {
  test("oito pessoas comprando a última vaga: uma cobrança, uma vaga guardada", async () => {
    for (let rodada = 0; rodada < 5; rodada++) {
      const t = await turma({ vagas: 1 });
      const gente = await Promise.all(Array.from({ length: 8 }, () => pessoa()));
      const r = await Promise.all(gente.map((g) => pedir(g.id, t.id)));
      expect(r.filter((x) => x.ok), `rodada ${rodada}`).toHaveLength(1);
      expect(await banco.payment.count({ where: { inscricao: { cohortId: t.id } } })).toBe(1);
      // A vaga guardada vale também contra o admin e contra diminuir a turma.
      expect(await vagas.colocarNaTurma(banco, t.id, (await pessoa()).id)).toEqual({ ok: false, motivo: "lotada" });
      expect((await vagas.alterarTurma(banco, t.id, { vagas: 0 })).ok).toBe(false);
    }
  });

  test("reserva vencida e vaga tomada: quem paga ganha o acesso, vai para a frente da fila, e todos são avisados", async () => {
    const t = await turma({ vagas: 1 });
    const [lenta, rapida, espera] = [await pessoa("Lenta"), await pessoa("Rápida"), await pessoa("Espera")];
    const p = await comprado(lenta.id, t.id);
    await banco.inscricao.update({ where: { id: p.inscricaoId! }, data: { reservaAte: new Date(Date.now() - 1000) } });
    const q = await comprado(rapida.id, t.id);
    await noAsaas(q, { status: "RECEIVED" });
    await avisar(q.gatewayId);
    expect(await naTurma(t.id, rapida.id)).toBe(1);
    expect((await vagas.esperarTurma(banco, t.id, espera)).ok).toBe(true);

    await noAsaas(p, { status: "RECEIVED" });
    await avisar(p.gatewayId);
    expect(await ler(p.id)).toMatchObject({ status: "PAGO", inscricao: { listaDeEspera: true, fila: t.id, pagaEm: expect.any(Date) } });
    expect(await acessos(lenta.id)).toBe(1);
    expect(await naTurma(t.id)).toBe(1);

    const n = await logado(lenta.email);
    expect(await (await n.pedir(`/app/inscricao/${p.id}`)).text()).toContain("Falta a vaga na turma");
    expect(await (await n.pedir("/app/turma")).text()).toContain("Você é o primeiro da lista.");
    expect(await (await (await logado(espera.email)).pedir("/app/turma")).text()).toContain("Há 1 pessoa antes de você.");
    expect(await (await admin.pedir("/admin")).text()).toContain("sem vaga");
    expect(await (await admin.pedir("/admin/inscricoes?filtro=sem-vaga")).text()).toContain(lenta.nome);
    expect(await banco.notification.count({ where: { assunto: "pagamento.equipe", link: `/admin/inscricoes/${p.id}` } })).toBe(1);

    // Nem a pessoa nem o admin apagam por engano o lugar de quem pagou.
    const tirar = (await formularios(admin, `/admin/turmas/${t.id}/espera`)).find((f) => f.tem("id"))!;
    expect(tirar.tem("id", p.inscricaoId!)).toBe(false);
    // Abriu vaga: chama quem pagou, embora a outra tenha chegado antes.
    await banco.cohort.update({ where: { id: t.id }, data: { vagas: 2 } });
    expect(await vagas.chamarProximo(banco, t.id, t.id)).toMatchObject({ ok: true, userId: lenta.id });
    expect(await banco.payment.count({ where: { id: p.id, status: "PAGO", inscricaoId: p.inscricaoId } })).toBe(1);
  });

  test("turma cancelada entre a cobrança e o pagamento: acesso liberado e fila da cidade", async () => {
    const t = await turma({ cidade: "Echaporã" });
    const eu = await pessoa();
    const p = await comprado(eu.id, t.id);
    await banco.cohort.update({ where: { id: t.id }, data: { situacao: "CANCELADA" } });
    await noAsaas(p, { status: "RECEIVED" });
    await avisar(p.gatewayId);
    expect(await ler(p.id)).toMatchObject({ status: "PAGO", inscricao: { listaDeEspera: true, fila: "cidade:SP:echapora" } });
    expect(await acessos(eu.id)).toBe(1);
  });

  test("vencida e cancelada soltam a vaga; cancelar o que já foi pago mostra o pagamento", async () => {
    const t = await turma({ vagas: 1 });
    const p = await comprado((await pessoa()).id, t.id);
    await noAsaas(p, { status: "OVERDUE" });
    await avisar(p.gatewayId, { event: "PAYMENT_OVERDUE" });
    const q = await comprado((await pessoa()).id, t.id);
    expect(await compras.cancelarCobranca(banco, provedor, q.id)).toBe("CANCELADO");
    expect(await provedor.asaas.consultar(q.gatewayId!)).toMatchObject({ apagada: true });
    const eu = await pessoa();
    const r = await comprado(eu.id, t.id);
    await noAsaas(r, { status: "RECEIVED" });
    expect(await compras.cancelarCobranca(banco, provedor, r.id)).toBe("PAGO");
    expect(await naTurma(t.id, eu.id)).toBe(1);
  });

  test("refazer depois de vencer fecha a cobrança antiga antes de abrir outra", async () => {
    const eu = await pessoa();
    const p = await comprado(eu.id, null);
    await noAsaas(p, { status: "OVERDUE" });
    await avisar(p.gatewayId);
    const q = await comprado(eu.id, null);
    expect(q.id).not.toBe(p.id);
    expect(await provedor.asaas.consultar(p.gatewayId!)).toMatchObject({ apagada: true });
    // Se a antiga tinha sido paga, não nasce outra.
    const outro = await pessoa();
    const a = await comprado(outro.id, null);
    await noAsaas(a, { status: "OVERDUE" });
    await avisar(a.gatewayId);
    await noAsaas(a, { status: "RECEIVED" });
    expect(await pedir(outro.id, null)).toEqual({ ok: true, pagamentoId: a.id });
    expect((await ler(a.id)).status).toBe("PAGO");
    expect(await pedir(outro.id, null)).toMatchObject({ ok: false, mensagem: expect.stringContaining("já está ativo") });
  });

  test("duas cobranças diferentes pagas: um acesso só, as duas registradas; devolver uma mantém o acesso", async () => {
    const eu = await pessoa();
    const a = await comprado(eu.id, null);
    await compras.cancelarCobranca(banco, provedor, a.id);
    const b = await comprado(eu.id, null);
    // O Pix da primeira foi pago no mesmo instante em que ela era cancelada.
    await noAsaas(a, { status: "RECEIVED", deleted: false });
    await noAsaas(b, { status: "RECEIVED" });
    await Promise.all([avisar(a.gatewayId), avisar(b.gatewayId), avisar(a.gatewayId), avisar(b.gatewayId)]);
    const dois = [await ler(a.id), await ler(b.id)];
    expect(dois.map((x) => x.status)).toEqual(["PAGO", "PAGO"]);
    expect(await banco.subscription.count({ where: { userId: eu.id } })).toBe(1);
    expect(dois.filter((x) => x.problema === "pago-em-dobro")).toHaveLength(1);

    const comAcesso = dois.find((x) => x.subscriptionId)!;
    await noAsaas(comAcesso, { status: "REFUNDED" });
    await avisar(comAcesso.gatewayId, { event: "PAYMENT_REFUNDED" });
    expect(await acessos(eu.id)).toBe(1);
    const outra = await ler(dois.find((x) => x.id !== comAcesso.id)!.id);
    expect(outra).toMatchObject({ status: "PAGO", problema: null, subscriptionId: comAcesso.subscriptionId });
  });

  test("devolvido: acaba o acesso, solta a vaga e não volta a valer; contestado para e pode voltar", async () => {
    const t = await turma({ vagas: 1 });
    const eu = await pessoa();
    const p = await comprado(eu.id, t.id);
    await noAsaas(p, { status: "RECEIVED" });
    await avisar(p.gatewayId);
    const fim = (await ler(p.id)).assinatura!.cicloFimEm;

    await noAsaas(p, { status: "CHARGEBACK_REQUESTED" });
    await avisar(p.gatewayId, { event: "PAYMENT_CHARGEBACK_REQUESTED" });
    expect(await ler(p.id)).toMatchObject({ status: "CONTESTADO", assinatura: { status: "SUSPENSA" } });
    expect(await naTurma(t.id, eu.id)).toBe(1);
    await noAsaas(p, { status: "RECEIVED" });
    await avisar(p.gatewayId);
    expect(await ler(p.id)).toMatchObject({ status: "PAGO", assinatura: { status: "ATIVA", cicloFimEm: fim } });

    await noAsaas(p, { status: "REFUNDED" });
    await avisar(p.gatewayId, { event: "PAYMENT_REFUNDED" });
    expect(await ler(p.id)).toMatchObject({ status: "ESTORNADO", estornadoEm: expect.any(Date), assinatura: { status: "EXPIRADA" } });
    expect(await naTurma(t.id)).toBe(0);
    await noAsaas(p, { status: "RECEIVED" });
    await avisar(p.gatewayId);
    expect((await ler(p.id)).status).toBe("ESTORNADO");
    expect(await acessos(eu.id)).toBe(0);
    const historico = await banco.adminAuditLog.findMany({ where: { entidade: "Payment", entidadeId: p.id }, orderBy: { criadoEm: "asc" } });
    expect(historico.map((h) => h.acao)).toEqual(["pagamento.criado", "pagamento.confirmado", "pagamento.contestado", "pagamento.confirmado", "pagamento.estornado"]);
  });

  test("quem a equipe já colocou na turma paga sem perder nem dobrar o lugar", async () => {
    const t = await turma({ vagas: 1 });
    const eu = await pessoa();
    await vagas.colocarNaTurma(banco, t.id, eu.id);
    const p = await comprado(eu.id, t.id);
    await noAsaas(p, { status: "RECEIVED" });
    await avisar(p.gatewayId);
    expect(await ler(p.id)).toMatchObject({ status: "PAGO", inscricao: { listaDeEspera: false } });
    expect(await naTurma(t.id)).toBe(1);
  });
});

describe("o admin", () => {
  test("vê a lista e o histórico, confere no provedor e não tem como dar por pago", async () => {
    const eu = await pessoa("Conferida");
    const p = await comprado(eu.id, null);
    const rota = `/admin/inscricoes/${p.id}`;
    const forms = (await formularios(admin, rota)).filter((f) => f.tem("id", p.id));
    expect(forms).toHaveLength(1);
    await forms[0]!.enviar(admin, { status: "PAGO", passo: "pagar", valor: "0" });
    expect((await ler(p.id)).status).toBe("PENDENTE");
    await noAsaas(p, { status: "RECEIVED" });
    expect(await (await forms[0]!.enviar(admin)).text()).toContain("a situação mudou");
    expect((await ler(p.id)).status).toBe("PAGO");
    expect(await (await admin.pedir(rota)).text()).toContain("Pagamento confirmado");
    // Aluno com o formulário do admin não consulta nada.
    const r = await forms[0]!.enviar(await logado(eu.email));
    expect(r.headers.get("location") ?? "").toContain("sem-permissao");
  });
});

/** Manda o formulário capturado sem abrir a página: a ação roda antes de a página responder. */
function mandarFormulario(n: ReturnType<typeof navegadorDe>) {
  const corpo = new FormData();
  for (const [k, v] of [...formularioCapturado.campos, ...Object.entries(CAMPOS)]) corpo.append(k, v);
  return n.pedir("/app/inscricao", { method: "POST", body: corpo });
}

describe("compra desligada", () => {
  test("o mesmo envio, com a compra ligada, cria a cobrança (prova que os casos abaixo chegam à ação)", async () => {
    const eu = await pessoa();
    expect((await mandarFormulario(await logado(eu.email))).headers.get("location")).toContain("/app/inscricao/");
    expect(await banco.payment.count({ where: { userId: eu.id } })).toBe(1);
  });

  const casos: [string, Record<string, string>][] = [
    ["padrão", {}],
    ["asaas sem chave", { PAGAMENTO: "asaas", PAGAMENTO_LIBERADO: FRASE_DE_LIBERACAO, ASAAS_WEBHOOK_TOKEN: TOKEN }],
    ["asaas com chave e sem liberação", { PAGAMENTO: "asaas", ASAAS_API_KEY: CHAVE_FALSA, ASAAS_WEBHOOK_TOKEN: TOKEN }],
    ["simulado em produção", { PAGAMENTO: "simulado", PUBLIC_APP_URL: "https://app.funcode.com.br", ASAAS_WEBHOOK_TOKEN: TOKEN }],
  ];
  test.each(casos)("%s: nada aparece e o servidor recusa", async (nome, env) => {
    const fechado = await subirAmbiente(env);
    const db = new PrismaClient({ datasourceUrl: fechado.env.DATABASE_URL });
    try {
      const u = await db.user.create({ data: { nome: "Aluna", email: "aluna@exemplo.test", senhaHash } });
      const n = navegadorDe(fechado.url, "aluna");
      expect(await n.entrar(u.email, SENHA)).toBe(true);
      expect(await n.vai("/app/inscricao")).toBe("404");
      for (const rota of ["/app", "/app/turma"]) {
        const html = await (await n.pedir(rota)).text();
        expect(html).not.toContain("/app/inscricao");
        expect(html).not.toContain("Ambiente de teste");
      }
      // O formulário tirado de um portal com a compra ligada, mandado a este.
      const r = await mandarFormulario(n);
      expect(r.status).toBe(404);
      expect(r.headers.get("location")).toBeNull();
      expect([await db.payment.count(), await db.inscricao.count(), await db.cobrancaSimulada.count(), await db.subscription.count()]).toEqual([0, 0, 0, 0]);
      const aviso = await n.pedir("/api/pagamentos/aviso", { method: "POST", headers: { "asaas-access-token": TOKEN }, body: '{"payment":{"id":"pay_1"}}' });
      expect(aviso.status).toBe(404);
      if (nome !== "padrão") expect(fechado.registro()).toContain("Pagamento desligado.");
      expect(fechado.registro()).not.toMatch(/aact_|REDE BLOQUEADA/);
    } finally {
      await db.$disconnect();
      await fechado.parar();
    }
    // Sobe um banco novo aqui dentro: no Windows, só criar o banco já levou de 10 a 74 s.
  }, 300_000);
});

// Por último: olha tudo o que os testes deixaram.
test("o CPF não ficou em nenhuma tabela nem no log, e ninguém tentou sair para a rede", async () => {
  const tabelas = await banco.$queryRaw<{ t: string }[]>`SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public'`;
  expect(tabelas.length).toBeGreaterThan(20);
  for (const { t } of tabelas) {
    const [{ n }] = (await banco.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "${t}" x WHERE x::text ~ '529\\.?982\\.?247'`)) as [{ n: number }];
    expect(n, t).toBe(0);
  }
  expect(amb.registro()).not.toMatch(/529\.?982\.?247|REDE BLOQUEADA/);
  expect(tentativas).toEqual([]);
  // O bloqueio funciona de verdade: uma tentativa é barrada e anotada.
  await expect(fetch("https://api.asaas.com/v3/payments")).rejects.toThrow();
  expect(tentativas).toEqual(["api.asaas.com"]);
});
