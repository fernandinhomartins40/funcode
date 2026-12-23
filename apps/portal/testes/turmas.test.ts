import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { paginar } from "@/lib/paginas";
import { alterarTurma, chamarProximo, colocarNaTurma, esperarCidade, esperarTurma, filaDaCidade } from "@/server/vagas";
import { formularios, navegadorDe, subirAmbiente } from "./ambiente";

let amb: Awaited<ReturnType<typeof subirAmbiente>>;
let banco: PrismaClient;
/** Um cliente por disputante: cada um com a própria conexão, como pessoas diferentes. */
let conexoes: PrismaClient[] = [];
let cursoId = "";
let senhaHash = "";
let admin: ReturnType<typeof navegadorDe>;
const SENHA = "senha-de-teste-123";

beforeAll(async () => {
  amb = await subirAmbiente();
  const novo = () => new PrismaClient({ datasourceUrl: `${amb.env.DATABASE_URL}?connection_limit=1&pool_timeout=30` });
  banco = new PrismaClient({ datasourceUrl: amb.env.DATABASE_URL });
  conexoes = Array.from({ length: 8 }, novo);
  await Promise.all(conexoes.map((c) => c.$connect()));
  cursoId = (await banco.course.findUniqueOrThrow({ where: { slug: "fun-code" } })).id;
  admin = navegadorDe(amb.url, "admin");
  expect(await admin.entrar(amb.admin.email, amb.admin.senha)).toBe(true);
  // O hash de uma conta criada pelo cadastro serve para todas as de teste.
  await navegadorDe(amb.url, "molde").json("/api/cadastro", { nome: "Molde", email: "molde@exemplo.test", senha: SENHA, confirmarSenha: SENHA, maior: true });
  senhaHash = (await banco.user.findUniqueOrThrow({ where: { email: "molde@exemplo.test" } })).senhaHash;
});
afterAll(async () => {
  await Promise.all([banco, ...conexoes].map((c) => c?.$disconnect()));
  await amb?.parar();
});

let serie = 0;
function pessoa(nome = "Pessoa", mais: { papel?: "ALUNO" | "INSTRUTOR"; telefone?: string; criadoEm?: Date } = {}) {
  const n = ++serie;
  return banco.user.create({ data: { nome: `${nome} ${n}`, email: `p${n}@exemplo.test`, senhaHash, maioridadeConfirmadaEm: new Date(), ...mais } });
}
const turma = (mais: Partial<Parameters<PrismaClient["cohort"]["create"]>[0]["data"]> = {}) =>
  banco.cohort.create({ data: { nome: `Turma ${++serie}`, courseId: cursoId, situacao: "INSCRICOES_ABERTAS", ...mais } as never });
const naTurma = (cohortId: string) => banco.cohortMember.count({ where: { cohortId } });
async function logado(email: string) {
  const n = navegadorDe(amb.url, email);
  expect(await n.entrar(email, SENHA)).toBe(true);
  return n;
}
/** O formulário da página que tem este campo escondido com este valor. */
async function formulario(n: ReturnType<typeof navegadorDe>, caminho: string, nome: string, valor?: string) {
  const f = (await formularios(n, caminho)).find((x) => x.tem(nome, valor));
  expect(f, `formulário com ${nome}=${valor} em ${caminho}`).toBeTruthy();
  return f!;
}

describe("última vaga", () => {
  test("duas pessoas ao mesmo tempo: uma matrícula só, 30 vezes seguidas", async () => {
    for (let rodada = 0; rodada < 30; rodada++) {
      const t = await turma({ vagas: 1 });
      const [a, b] = [await pessoa(), await pessoa()];
      const r = await Promise.all([colocarNaTurma(conexoes[0]!, t.id, a.id), colocarNaTurma(conexoes[1]!, t.id, b.id)]);
      expect(r.filter((x) => x.ok), `rodada ${rodada}`).toHaveLength(1);
      expect(r.find((x) => !x.ok)).toMatchObject({ motivo: "lotada" });
      expect(await naTurma(t.id)).toBe(1);
    }
  });

  test("oito disputando três vagas, por caminhos diferentes (admin e fila)", async () => {
    for (let rodada = 0; rodada < 8; rodada++) {
      const t = await turma({ vagas: 0 });
      const fila = [await pessoa(), await pessoa(), await pessoa(), await pessoa()];
      for (const p of fila) expect(await esperarTurma(banco, t.id, p)).toEqual({ ok: true });
      await banco.cohort.update({ where: { id: t.id }, data: { vagas: 3 } });
      const diretos = [await pessoa(), await pessoa(), await pessoa(), await pessoa()];
      const r = await Promise.all([
        ...diretos.map((p, i) => colocarNaTurma(conexoes[i]!, t.id, p.id)),
        ...diretos.map((_, i) => chamarProximo(conexoes[4 + i]!, t.id, t.id)),
      ]);
      expect(r.filter((x) => x.ok), `rodada ${rodada}`).toHaveLength(3);
      expect(await naTurma(t.id)).toBe(3);
    }
  });

  test("diminuir as vagas enquanto alguém entra nunca deixa a turma acima do limite", async () => {
    for (let rodada = 0; rodada < 20; rodada++) {
      const t = await turma({ vagas: 2 });
      expect((await colocarNaTurma(banco, t.id, (await pessoa()).id)).ok).toBe(true);
      const b = await pessoa();
      const [entrou, reduziu] = await Promise.all([colocarNaTurma(conexoes[0]!, t.id, b.id), alterarTurma(conexoes[1]!, t.id, { vagas: 1 })]);
      // Ou a entrada veio antes e a redução é recusada, ou o contrário. Nunca as duas.
      expect(Number(entrou.ok) + Number(reduziu.ok), `rodada ${rodada}`).toBe(1);
      const { vagas } = await banco.cohort.findUniqueOrThrow({ where: { id: t.id } });
      expect(await naTurma(t.id)).toBeLessThanOrEqual(vagas!);
    }
  });

  test("pelo portal: dois envios do admin ao mesmo tempo para a última vaga, 10 vezes", async () => {
    for (let rodada = 0; rodada < 10; rodada++) {
      const t = await turma({ vagas: 1 });
      const [a, b] = [await pessoa(), await pessoa()];
      const caminho = `/admin/turmas/${t.id}/alunos`;
      const f = await formulario(admin, caminho, "cohortId", t.id);
      const respostas = await Promise.all([f.enviar(admin, { email: a.email }), f.enviar(admin, { email: b.email })]);
      const textos = await Promise.all(respostas.map((r) => r.text()));
      expect(textos.filter((x) => x.includes("entrou na turma."))).toHaveLength(1);
      expect(textos.filter((x) => x.includes("A turma está lotada."))).toHaveLength(1);
      expect(await naTurma(t.id), `rodada ${rodada}`).toBe(1);
    }
  });

  test("turma cancelada ou concluída não recebe; quem já está não conta duas vezes", async () => {
    const [p, q] = [await pessoa(), await pessoa()];
    for (const situacao of ["CANCELADA", "CONCLUIDA"] as const) {
      expect(await colocarNaTurma(banco, (await turma({ situacao })).id, p.id)).toEqual({ ok: false, motivo: "encerrada" });
    }
    const t = await turma({ vagas: 1 });
    expect((await colocarNaTurma(banco, t.id, q.id)).ok).toBe(true);
    expect(await colocarNaTurma(banco, t.id, q.id)).toEqual({ ok: false, motivo: "ja-na-turma" });
  });
});

describe("lista de espera", () => {
  test("turma cheia: só entra quando lotada, sem repetir, e o admin chama na ordem de chegada", async () => {
    const t = await turma({ vagas: 1, modalidade: "PRESENCIAL", cidade: "Palmital", uf: "SP", local: "Sala" });
    const [dentro, primeira, segunda] = [await pessoa(), await pessoa("Primeira"), await pessoa("Segunda")];
    expect(await esperarTurma(banco, t.id, primeira)).toEqual({ ok: false, motivo: "com-vaga" });
    await colocarNaTurma(banco, t.id, dentro.id);
    expect(await esperarTurma(banco, t.id, dentro)).toEqual({ ok: false, motivo: "ja-na-turma" });

    // Pelo portal, como o aluno faz. Sem marcar os 18 anos não entra.
    const n1 = await logado(primeira.email);
    const n2 = await logado(segunda.email);
    const entrar = await formulario(n1, "/app/turma", "cohortId", t.id);
    expect(await (await entrar.enviar(n1)).text()).toContain("18 anos ou mais");
    expect(await banco.inscricao.count({ where: { fila: t.id } })).toBe(0);
    await entrar.enviar(n1, { maior: "on" });
    await entrar.enviar(n1, { maior: "on" });
    await entrar.enviar(n2, { maior: "on" });
    const fila = await banco.inscricao.findMany({ where: { fila: t.id }, orderBy: { criadoEm: "asc" } });
    expect(fila.map((i) => i.userId)).toEqual([primeira.id, segunda.id]);
    expect(fila[0]!.aceiteEm).toBeTruthy();
    expect(await (await n2.pedir("/app/turma")).text()).toContain("Há 1 pessoa antes de você.");
    expect(await (await n1.pedir("/app")).text()).toContain("Você está na lista de espera");

    // Sem vaga, chamar não passa ninguém na frente.
    expect(await chamarProximo(banco, t.id, t.id)).toEqual({ ok: false, motivo: "lotada" });
    await banco.cohort.update({ where: { id: t.id }, data: { vagas: 2 } });
    const chamar = await formulario(admin, `/admin/turmas/${t.id}/espera`, "fila", t.id);
    expect(await (await chamar.enviar(admin)).text()).toContain("entrou na turma e recebeu o aviso");
    expect(await banco.cohortMember.count({ where: { cohortId: t.id, userId: primeira.id } })).toBe(1);
    expect(await banco.cohortMember.count({ where: { cohortId: t.id, userId: segunda.id } })).toBe(0);
    expect(await banco.notification.count({ where: { userId: primeira.id, assunto: "fila.chamada" } })).toBe(1);
    // Fica o registro do pedido, fora da fila.
    expect(await banco.inscricao.findFirstOrThrow({ where: { userId: primeira.id } })).toMatchObject({ listaDeEspera: false, fila: null, cohortId: t.id });
    expect(await (await n2.pedir("/app/turma")).text()).toContain("Você é o primeiro da lista.");
    expect(await banco.adminAuditLog.count({ where: { acao: "turma.fila.chamado", entidadeId: t.id } })).toBe(1);
  });

  test("a mesma pessoa pedindo várias vezes ao mesmo tempo ocupa um lugar", async () => {
    const t = await turma({ vagas: 0 });
    const p = await pessoa();
    const r = await Promise.all(conexoes.map((c) => esperarTurma(c, t.id, p)));
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    const c = await Promise.all(conexoes.map((x) => esperarCidade(x, "Ourinhos", "SP", p)));
    expect(c.filter((x) => x.ok)).toHaveLength(1);
    expect(await banco.inscricao.count({ where: { userId: p.id } })).toBe(2);
  });

  test("cidade sem turma: junta acento e maiúscula, e a turma nova chama da fila da cidade", async () => {
    expect(filaDaCidade("  São  José dos Campos ", "sp")).toBe(filaDaCidade("sao jose dos campos", "SP"));
    expect(filaDaCidade("Palmital", "SP")).not.toBe(filaDaCidade("Palmital", "PR"));
    const [a, b] = [await pessoa("Cida"), await pessoa("Beto")];
    const n = await logado(a.email);
    const pedir = (await formularios(n, "/app/turma")).find((f) => f.html.includes(`name="cidade"`));
    await pedir!.enviar(n, { cidade: "Cândido Mota", uf: "SP", maior: "on" });
    expect(await esperarCidade(banco, "candido mota", "SP", a)).toEqual({ ok: false, motivo: "ja-na-fila" });
    expect((await esperarCidade(banco, "CANDIDO MOTA", "SP", b)).ok).toBe(true);
    const chave = filaDaCidade("Cândido Mota", "SP");
    expect(await banco.inscricao.count({ where: { fila: chave } })).toBe(2);
    expect(await (await admin.pedir("/admin/turmas/espera")).text()).toContain("Criar turma");

    // Duas turmas da cidade chamando juntas levam pessoas diferentes.
    const turmas = [await turma({ cidade: "Cândido Mota", uf: "SP", vagas: 5, modalidade: "PRESENCIAL" }), await turma({ cidade: "Candido Mota", uf: "SP", vagas: 5, modalidade: "PRESENCIAL" })];
    expect(await esperarCidade(banco, "Cândido Mota", "SP", await pessoa())).toEqual({ ok: false, motivo: "com-vaga" });
    const r = await Promise.all(turmas.map((t, i) => chamarProximo(conexoes[i]!, t.id, chave)));
    expect(new Set(r.map((x) => (x.ok ? x.userId : x.motivo)))).toEqual(new Set([a.id, b.id]));
    // A fila de uma cidade não serve a turma de outra.
    expect(await chamarProximo(banco, (await turma({ cidade: "Assis", uf: "SP" })).id, chave)).toEqual({ ok: false, motivo: "nao-existe" });
  });

  test("conta suspensa é pulada; sair e tirar da fila funcionam", async () => {
    const t = await turma({ vagas: 0 });
    const [a, b, c] = [await pessoa(), await pessoa(), await pessoa()];
    for (const p of [a, b, c]) await esperarTurma(banco, t.id, p);
    await banco.user.update({ where: { id: a.id }, data: { situacao: "SUSPENSO" } });
    await banco.cohort.update({ where: { id: t.id }, data: { vagas: 1 } });
    expect(await chamarProximo(banco, t.id, t.id)).toMatchObject({ ok: true, userId: b.id });

    const nc = await logado(c.email);
    const linha = await banco.inscricao.findFirstOrThrow({ where: { userId: c.id } });
    const sair = await formulario(nc, "/app/turma", "id", linha.id);
    // Outra pessoa com o mesmo formulário não tira ninguém.
    await sair.enviar(await logado((await pessoa()).email));
    expect(await banco.inscricao.count({ where: { id: linha.id } })).toBe(1);
    await sair.enviar(nc);
    expect(await banco.inscricao.count({ where: { id: linha.id } })).toBe(0);

    const doA = await banco.inscricao.findFirstOrThrow({ where: { userId: a.id } });
    await (await formulario(admin, `/admin/turmas/${t.id}/espera`, "id", doA.id)).enviar(admin);
    expect(await banco.inscricao.count({ where: { id: doA.id } })).toBe(0);
  });
});

describe("quem vê o quê", () => {
  test("professor só vê as próprias turmas, em todas as abas; admin vê todas", async () => {
    const [prof, outro] = [await pessoa("Prof", { papel: "INSTRUTOR" }), await pessoa("Outro", { papel: "INSTRUTOR" })];
    const t = await turma({ instrutorId: prof.id });
    const aluno = await pessoa("Colega", { telefone: "(18) 90000-7777" });
    await colocarNaTurma(banco, t.id, aluno.id);
    const [dono, alheio] = [await logado(prof.email), await logado(outro.email)];
    for (const aba of ["", "/encontros", "/alunos"]) {
      const rota = `/professor/turmas/${t.id}${aba}`;
      expect(await dono.vai(rota), rota).toBe("200");
      expect(await admin.vai(rota), rota).toBe("200");
      expect(await alheio.vai(rota), rota).toBe("404");
      for (const headers of [{}, { RSC: "1" }] as Record<string, string>[]) {
        expect(await (await alheio.pedir(rota, { headers })).text()).not.toContain(aluno.nome);
      }
    }
    for (const aba of ["", "/encontros", "/alunos", "/espera", "/dados"]) {
      expect(await dono.vai(`/admin/turmas/${t.id}${aba}`)).toBe("/professor?erro=sem-permissao");
    }
  });

  test("aluno não vê os colegas, a fila dos outros nem a sala de turma em que não está", async () => {
    const t = await turma({ vagas: 2, modalidade: "ONLINE", linkOnline: "https://sala.exemplo.test/secreta", observacoes: "nota interna" });
    const [eu, colega, fora, espera] = [await pessoa("Eu"), await pessoa("Colega", { telefone: "(18) 90000-8888" }), await pessoa("Fora"), await pessoa("Esperando")];
    await colocarNaTurma(banco, t.id, eu.id);
    await colocarNaTurma(banco, t.id, colega.id);
    await esperarTurma(banco, t.id, espera);
    const encontro = await banco.cohortMeeting.create({ data: { cohortId: t.id, ordem: 1, data: new Date("2020-01-01T00:00:00Z"), modalidade: "REMOTO" } });
    await banco.meetingAttendance.create({ data: { meetingId: encontro.id, userId: colega.id, situacao: "FALTA" } });
    const rotas = ["/app", "/app/turma", "/app/notificacoes", "/app/perfil", "/app/trilha"];
    for (const [quem, veASala] of [[eu, true], [fora, false]] as const) {
      const n = await logado(quem.email);
      for (const rota of rotas) {
        for (const headers of [{}, { RSC: "1" }] as Record<string, string>[]) {
          const tudo = await (await n.pedir(rota, { headers })).text();
          for (const segredo of [colega.nome, colega.email, colega.telefone!, colega.id, espera.nome, espera.email, "nota interna"]) {
            expect(tudo, `${quem.nome} em ${rota}`).not.toContain(segredo);
          }
        }
      }
      expect((await (await n.pedir("/app/turma")).text()).includes("sala.exemplo.test")).toBe(veASala);
    }
  });

  test("os formulários do admin, enviados por aluno ou professor, não mudam nada", async () => {
    const t = await turma({ vagas: 5 });
    const [aluno, prof, membro, esperando] = [await pessoa(), await pessoa("Prof", { papel: "INSTRUTOR" }), await pessoa(), await pessoa()];
    await banco.cohort.update({ where: { id: t.id }, data: { instrutorId: prof.id } });
    await colocarNaTurma(banco, t.id, membro.id);
    await banco.cohort.update({ where: { id: t.id }, data: { vagas: 1 } });
    await esperarTurma(banco, t.id, esperando);
    await banco.cohort.update({ where: { id: t.id }, data: { vagas: 5 } });
    const linha = await banco.inscricao.findFirstOrThrow({ where: { userId: esperando.id } });
    const forms = [
      await formulario(admin, `/admin/turmas/${t.id}/alunos`, "userId", membro.id),
      await formulario(admin, `/admin/turmas/${t.id}/espera`, "fila", t.id),
      await formulario(admin, `/admin/turmas/${t.id}/espera`, "id", linha.id),
      await formulario(admin, "/admin/curso", "publicado", "sim").catch(() => null),
    ].filter((f) => f !== null);
    const adicionar = (await formularios(admin, `/admin/turmas/${t.id}/alunos`)).find((f) => f.tem("cohortId", t.id) && !f.tem("userId"))!;
    const antes = async () => [await naTurma(t.id), await banco.inscricao.count({ where: { fila: t.id } }), await banco.course.findUniqueOrThrow({ where: { id: cursoId }, select: { publicado: true } })];
    const inicial = await antes();
    for (const quem of [await logado(aluno.email), await logado(prof.email), navegadorDe(amb.url, "anonimo")]) {
      for (const f of [...forms, adicionar]) await f.enviar(quem, { email: aluno.email });
    }
    expect(await antes()).toEqual(inicial);
  });
});

describe("publicar o curso", () => {
  test("publica e volta pelo admin, registra no histórico e muda o que o aluno vê", async () => {
    await banco.course.update({ where: { id: cursoId }, data: { publicado: false } });
    // Sem lição não há o que publicar.
    await (await formulario(admin, "/admin/curso", "courseId", cursoId)).enviar(admin);
    expect((await banco.course.findUniqueOrThrow({ where: { id: cursoId } })).publicado).toBe(false);

    const modulo = await banco.module.create({ data: { courseId: cursoId, titulo: "Semana 1", ordem: 1 } });
    const licao = await banco.lesson.create({ data: { moduleId: modulo.id, titulo: "Lição publicada", ordem: 1, conteudo: { blocos: [] } } });
    const u = await pessoa("Aluna");
    const plano = await banco.plan.create({ data: { nome: "Teste", slug: "teste", precoCentavos: 0, cursos: { create: { courseId: cursoId } } } });
    await banco.subscription.create({ data: { userId: u.id, planId: plano.id, status: "ATIVA", precoCentavos: 0, periodicidade: "UNICA", semExpiracao: true } });
    const aluna = await logado(u.email);
    expect(await aluna.vai(`/app/licao/${licao.id}`)).toBe("404");

    const publicar = await formulario(admin, "/admin/curso", "courseId", cursoId);
    await publicar.enviar(admin);
    await publicar.enviar(admin);
    expect(await aluna.vai(`/app/licao/${licao.id}`)).toBe("200");
    await (await formulario(admin, "/admin/curso", "publicado", "nao")).enviar(admin);
    expect(await aluna.vai(`/app/licao/${licao.id}`)).toBe("404");
    const registros = await banco.adminAuditLog.findMany({ where: { entidade: "Course" }, orderBy: { criadoEm: "asc" } });
    expect(registros.map((r) => r.acao)).toEqual(["curso.publicado", "curso.despublicado"]);
  });
});

describe("paginação de pessoas", () => {
  test("conta as páginas e não sai do que existe", () => {
    expect(paginar(undefined, 0)).toMatchObject({ pagina: 1, paginas: 1, pular: 0, de: 0, ate: 0 });
    expect(paginar("2", 60)).toMatchObject({ pagina: 2, paginas: 3, pular: 25, de: 26, ate: 50 });
    expect(paginar("999", 60)).toMatchObject({ pagina: 3, ate: 60 });
    for (const ruim of ["0", "-4", "x", "1.9"]) expect(paginar(ruim, 60).pagina).toBe(1);
  });

  test("todas as contas aparecem uma vez, com a busca e o filtro mantidos", async () => {
    const quando = new Date("2026-01-01T00:00:00Z");
    const nomes: string[] = [];
    // Mesmo instante de criação: o desempate tem de segurar a ordem.
    for (let i = 0; i < 60; i++) nomes.push((await pessoa("Paginada", { criadoEm: quando })).email);
    const vistos: string[] = [];
    for (const pagina of [1, 2, 3]) {
      const html = await (await admin.pedir(`/admin/alunos?q=Paginada&filtro=sem-acesso&pagina=${pagina}`)).text();
      const tabela = html.slice(html.indexOf("<tbody"), html.indexOf("</tbody>"));
      const desta = [...new Set([...tabela.matchAll(/p\d+@exemplo\.test/g)].map((m) => m[0]))];
      expect(desta).toHaveLength(pagina === 3 ? 10 : 25);
      vistos.push(...desta);
      expect(html).toContain(`href="/admin/alunos?filtro=sem-acesso&amp;q=Paginada&amp;pagina=${pagina === 3 ? 2 : pagina + 1}"`);
    }
    expect(vistos.sort()).toEqual(nomes.sort());
  });
});
