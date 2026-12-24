// As regras da missão da aula: quem recebe o convite, o que cada pessoa manda e o que o professor vê.
// O Codey aqui é a chave do aparelho e o contrato; o app de verdade está em missao-codey.test.ts.
import { createHash, randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { aulaParaOCodey } from "@funcode/contratos";
import { lerConteudo } from "@funcode/db/conteudo";
import { navegadorDe } from "./ambiente";
import { montarTurma, type Navegador } from "./aula-apoio";

const slides = lerConteudo()[0]!.roteiro;
const daMissao = slides.findIndex((s) => s.missao) + 1;
const missaoId = slides[daMissao - 1]!.missao!;

describe("missão da aula", () => {
  let t: Awaited<ReturnType<typeof montarTurma>>;
  let prof: Navegador;
  let mandar: (corpo: object) => Promise<any>;
  let total: number, versao: number;
  const chaves: string[] = [];
  const rede = () => navegadorDe(t.amb.url, "203.0.113.7");

  const codey = (chave: string, corpo?: object) =>
    rede().pedir("/api/codey/aula", { method: corpo ? "POST" : "GET", headers: { Authorization: `Bearer ${chave}`, ...(corpo && { "Content-Type": "application/json" }) }, ...(corpo && { body: JSON.stringify(corpo) }) });
  /** O que o Codey de um aluno recebe, sempre dentro do contrato. */
  const ver = async (i: number) => {
    const r = await codey(chaves[i]!);
    expect(r.status).toBe(200);
    return aulaParaOCodey.parse(await r.json());
  };
  const responder = (chave: string, convite: string, resposta: string) => codey(chave, { versao: 1, tipo: "resposta-ao-convite", convite, resposta });
  const pedir = (chave: string, convite: string, passo = 1) => codey(chave, { versao: 1, tipo: "pedir-ajuda", convite, passo });
  const cancelar = (chave: string, convite: string) => codey(chave, { versao: 1, tipo: "cancelar-ajuda", convite });
  const estado = async () => (await (await prof.pedir(`/api/aula/${t.encontro}/professor`)).json()) as any;
  const linhaDe = async (i: number) => (await estado()).missao.alunos.find((a: any) => a.nome === `Aluno Numero ${i + 1}`);
  const passoFeito = (i: number, passo: number, projeto = "Segredo do projeto") =>
    t.banco.$queryRaw`SELECT "ponte_registrar_passo"(${t.alunos[i]!.id}, ${projeto}, ${missaoId}, ${versao}::int, ${passo}::int, true, now()) AS r`;
  async function chaveNova(userId: string, nomePc: string) {
    const chave = `fcd_${randomBytes(32).toString("base64url")}`;
    await t.banco.dispositivo.create({ data: { userId, nomePc, chaveHash: createHash("sha256").update(chave).digest("hex") } });
    return chave;
  }

  let sessao = "";
  /** Começa a aula, vai ao slide da missão e abre. */
  async function abrir() {
    sessao = (await mandar({ acao: "comecar", semana: 1 })).sessao;
    const { passo } = await estado();
    if (passo !== daMissao) await mandar({ acao: "ir", sessao, de: passo, para: daMissao });
    return (await mandar({ acao: "abrir-missao", sessao, passo: daMissao })).missao;
  }

  beforeAll(async () => {
    t = await montarTurma(5);
    prof = await t.entrar("prof@exemplo.test");
    mandar = t.comandoDe(prof);
    for (const [i, a] of t.alunos.entries()) chaves.push(await chaveNova(a.id, `PC secreto ${i}`));
    const missao = await t.banco.missao.findUniqueOrThrow({ where: { id: missaoId } });
    [total, versao] = [(missao.conteudo as any).passos.length, missao.versao];
    expect(total).toBeGreaterThan(2);
  });
  beforeEach(async () => {
    await t.banco.liveSession.deleteMany({});
    await t.banco.projetoAluno.deleteMany({});
  });
  afterAll(() => t?.parar());

  test("abrir só vale no slide da missão, com a aula no ar, uma vez; a turma recebe e o convite não duplica", async () => {
    expect(await ver(0)).toMatchObject({ aula: false, convite: null });
    sessao = (await mandar({ acao: "comecar", semana: 1 })).sessao;
    expect(await ver(0)).toMatchObject({ aula: true, convite: null });
    const { passo } = await estado();
    expect(passo).not.toBe(daMissao);
    for (const x of [passo, daMissao, 0, 999, "x"]) expect((await mandar({ acao: "abrir-missao", sessao, passo: x })).missao, String(x)).toBeNull();
    await mandar({ acao: "ir", sessao, de: passo, para: daMissao });
    const respostas = await Promise.all(Array.from({ length: 6 }, () => mandar({ acao: "abrir-missao", sessao, passo: daMissao })));
    expect(new Set(respostas.map((r) => r.missao.id)).size).toBe(1);
    expect(await t.banco.missaoDaAula.count()).toBe(1);

    expect((await linhaDe(0)).situacao).toBe("sem-codey");
    const juntas = await Promise.all(Array.from({ length: 5 }, () => ver(0)));
    expect(juntas[0]).toEqual({ versao: 1, tipo: "aula", aula: true, convite: { id: respostas[0].missao.id, missao: { id: missaoId, versao }, resposta: null, ajuda: null } });
    expect(await t.banco.conviteMissao.count()).toBe(1);
    expect((await linhaDe(0)).situacao).toBe("convite");
    // Igual ao que já tem: sem corpo.
    const marca = (await codey(chaves[0]!)).headers.get("etag")!;
    expect((await rede().pedir("/api/codey/aula", { headers: { Authorization: `Bearer ${chaves[0]}`, "If-None-Match": marca } })).status).toBe(304);
    // Quem conecta depois, com a aula ainda no ar, também recebe. O slide pode já ter andado.
    await mandar({ acao: "ir", sessao, de: daMissao, para: daMissao - 1 });
    expect((await ver(3)).convite?.id).toBe(respostas[0].missao.id);
  });

  test("começar, recusar, mudar de ideia e dois computadores da mesma pessoa", async () => {
    const m = await abrir();
    expect((await responder(chaves[0]!, m.id, "comecou")).status).toBe(200);
    expect(await linhaDe(0)).toEqual({ nome: "Aluno Numero 1", situacao: "fazendo", passo: 1, parado: null, ajuda: null });
    const outro = await chaveNova(t.alunos[0]!.id, "PC secreto extra");
    expect((await (await codey(outro)).json()).convite.resposta, "respondeu em um computador, sai do outro").toBe("comecou");
    expect((await responder(outro, m.id, "recusou")).status).toBe(200);
    expect((await linhaDe(0)).situacao, "quem começou não volta atrás pelo outro").toBe("fazendo");

    for (let i = 0; i < 3; i++) expect((await responder(chaves[1]!, m.id, "recusou")).status).toBe(200);
    expect((await linhaDe(1)).situacao).toBe("recusou");
    expect((await ver(1)).convite?.resposta).toBe("recusou");
    expect((await responder(chaves[1]!, m.id, "comecou")).status).toBe(200);
    expect((await linhaDe(1)).situacao).toBe("fazendo");
    expect(await t.banco.conviteMissao.count({ where: { userId: t.alunos[1]!.id } })).toBe(1);
  });

  test("passo, fim, quem já tinha terminado e quem travou", async () => {
    // O aluno 3 terminou em casa, antes da aula; o 4 fez tudo e vai refazer.
    for (let n = 1; n <= total; n++) for (const i of [2, 3]) await passoFeito(i, n);
    const m = await abrir();
    expect((await linhaDe(2)).situacao).toBe("terminou");
    await responder(chaves[3]!, m.id, "comecou");
    expect(await linhaDe(3)).toMatchObject({ situacao: "fazendo", passo: 1 });
    await passoFeito(3, 1, "Outro projeto");
    expect(await linhaDe(3)).toMatchObject({ situacao: "fazendo", passo: 2 });

    await responder(chaves[0]!, m.id, "comecou");
    await passoFeito(0, 1);
    expect(await linhaDe(0)).toMatchObject({ situacao: "fazendo", passo: 2, parado: null });
    // Sem clicar no convite, mas já na missão: também conta.
    await passoFeito(4, 1);
    expect(await linhaDe(4)).toMatchObject({ situacao: "fazendo", passo: 2 });

    const atras = (min: number) => new Date(Date.now() - min * 60_000);
    await t.banco.missaoDaAula.updateMany({ data: { abertaEm: atras(40) } });
    await t.banco.conviteMissao.updateMany({ where: { userId: t.alunos[0]!.id }, data: { respondidoEm: atras(30) } });
    await t.banco.progressoMissao.updateMany({ where: { userId: t.alunos[0]!.id }, data: { iniciadoEm: atras(9) } });
    expect((await linhaDe(0)).parado, "nove minutos ainda não").toBeNull();
    await t.banco.progressoMissao.updateMany({ where: { userId: t.alunos[0]!.id }, data: { iniciadoEm: atras(12) } });
    expect((await linhaDe(0)).parado).toBe(12);
    expect((await estado()).missao.alunos[0].nome, "quem travou vem primeiro").toBe("Aluno Numero 1");
    // O relógio errado do computador do aluno não faz ninguém parecer parado: vale a hora em que o passo chegou.
    await passoFeito(0, 2);
    await t.banco.progressoMissao.updateMany({ where: { userId: t.alunos[0]!.id, passo: 2 }, data: { feitoEm: atras(300) } });
    expect(await linhaDe(0)).toMatchObject({ passo: 3, parado: null });
    for (let n = 3; n <= total; n++) await passoFeito(0, n);
    expect(await linhaDe(0)).toMatchObject({ situacao: "terminou", passo: null, parado: null });
  });

  test("ajuda: um pedido só, o professor atende, o aluno vê, cancela e pede de novo, no Codey e no celular", async () => {
    const m = await abrir();
    await responder(chaves[0]!, m.id, "comecou");
    const respostas = await Promise.all(Array.from({ length: 6 }, () => pedir(chaves[0]!, m.id, 1)));
    expect(respostas.map((r) => r.status)).toEqual(Array(6).fill(200));
    expect(await t.banco.pedidoAjuda.count()).toBe(1);
    expect((await pedir(chaves[0]!, m.id, 2)).status).toBe(200);
    const { ajuda } = await linhaDe(0);
    expect(ajuda).toMatchObject({ passo: 2, ha: 0 });
    expect(await t.banco.pedidoAjuda.count(), "o mesmo pedido anda de passo").toBe(1);
    expect((await pedir(chaves[0]!, m.id, total + 1)).status).toBe(404);
    for (const passo of [0, 21, "1", null]) expect((await codey(chaves[0]!, { versao: 1, tipo: "pedir-ajuda", convite: m.id, passo })).status).toBe(400);
    for (const extra of [{ texto: "me ajuda" }, { projeto: "x" }, { arquivos: [] }, { userId: t.alunos[1]!.id }]) expect((await codey(chaves[0]!, { versao: 1, tipo: "pedir-ajuda", convite: m.id, passo: 1, ...extra })).status).toBe(400);

    for (let i = 0; i < 2; i++) await mandar({ acao: "atender", sessao, pedido: ajuda.id });
    expect((await linhaDe(0)).ajuda).toBeNull();
    expect((await ver(0)).convite?.ajuda).toEqual({ passo: 2, situacao: "atendida" });

    // O mesmo aluno no celular: vê o atendido, pede e cancela. O passo sai do progresso, não do pedido.
    const cel = await t.entrar("aluno1@exemplo.test");
    const noCelular = async () => (await (await cel.pedir(`/api/aula/${t.encontro}`)).json()).missao;
    const doCelular = (pede: boolean) => cel.json(`/api/aula/${t.encontro}/ajuda`, { missao: m.id, pedir: pede, passo: 7 });
    expect(await noCelular()).toMatchObject({ id: m.id, total, passo: 1, resposta: "comecou", chegou: true, ajuda: { passo: 2, situacao: "atendida" } });
    await passoFeito(0, 1);
    await passoFeito(0, 2);
    expect((await doCelular(true)).status).toBe(200);
    expect((await ver(0)).convite?.ajuda).toEqual({ passo: 3, situacao: "aberta" });
    expect((await doCelular(false)).status).toBe(200);
    expect((await noCelular()).ajuda, "cancelado some; fica o último atendido").toEqual({ passo: 2, situacao: "atendida" });
    expect((await linhaDe(0)).ajuda).toBeNull();
    // Cancelar pelo Codey, e repetir.
    await pedir(chaves[0]!, m.id, 3);
    for (let i = 0; i < 2; i++) expect((await cancelar(chaves[0]!, m.id)).status).toBe(200);
    expect(await t.banco.pedidoAjuda.count({ where: { atendidoEm: null, canceladoEm: null } })).toBe(0);
  });

  test("um aluno não mexe no que é de outro, e nada do computador ou do projeto chega ao professor", async () => {
    const m = await abrir();
    for (const i of [0, 1]) await responder(chaves[i]!, m.id, "comecou");
    await pedir(chaves[0]!, m.id, 1);
    await passoFeito(0, 1);
    await cancelar(chaves[1]!, m.id);
    expect((await linhaDe(0)).ajuda).not.toBeNull();
    expect((await ver(1)).convite?.ajuda).toBeNull();
    const cel = await t.entrar("aluno2@exemplo.test");
    expect(JSON.stringify(await (await cel.pedir(`/api/aula/${t.encontro}`)).json())).not.toMatch(/Aluno Numero|Segredo do projeto|PC secreto/);
    const doProfessor = JSON.stringify(await estado());
    expect(doProfessor).not.toMatch(/Segredo do projeto|PC secreto|exemplo\.test/);
    for (const a of t.alunos) expect(doProfessor).not.toContain(a.id);
    expect(Object.keys((await linhaDe(0)) as object).sort()).toEqual(["ajuda", "nome", "parado", "passo", "situacao"]);
  });

  test("fechar e encerrar retiram o convite; quem clica depois recebe a mesma recusa de um convite inventado", async () => {
    const m = await abrir();
    const inventado = await responder(chaves[0]!, "clnaoexiste000000000", "comecou");
    const recusa = [inventado.status, await inventado.text()];
    expect(recusa[0]).toBe(404);
    const recusou = async (o: Response) => expect([o.status, await o.text()]).toEqual(recusa);
    await ver(0);
    await pedir(chaves[1]!, m.id);

    await mandar({ acao: "fechar-missao", sessao });
    expect((await ver(0)).convite).toBeNull();
    expect((await ver(0)).aula).toBe(true);
    await recusou(await responder(chaves[0]!, m.id, "comecou"));
    await recusou(await pedir(chaves[1]!, m.id));
    await recusou(await cancelar(chaves[1]!, m.id));
    const fechada = (await estado()).missao;
    expect([fechada.aberta, fechada.alunos.some((a: any) => a.ajuda)]).toEqual([false, false]);
    expect((await linhaDe(0)).situacao, "a recusa não vira começo").toBe("convite");

    // Abrir de novo é a mesma missão: volta para quem não respondeu.
    expect((await mandar({ acao: "abrir-missao", sessao, passo: daMissao })).missao.id).toBe(m.id);
    expect((await ver(0)).convite?.resposta).toBeNull();
    await mandar({ acao: "encerrar", sessao });
    expect(await ver(0)).toMatchObject({ aula: false, convite: null });
    await recusou(await responder(chaves[0]!, m.id, "comecou"));
    // Comando atrasado do professor não reabre nada.
    await mandar({ acao: "abrir-missao", sessao, passo: daMissao });
    expect(await t.banco.missaoDaAula.count({ where: { fechadaEm: null } })).toBe(0);

    // Aula esquecida aberta, já vencida: mesma recusa. Retomar não traz de volta a missão antiga sozinha.
    await mandar({ acao: "comecar", semana: 1 });
    await mandar({ acao: "abrir-missao", sessao, passo: daMissao });
    await t.banco.liveSession.update({ where: { id: sessao }, data: { iniciadaEm: new Date(Date.now() - 13 * 60 * 60_000) } });
    expect(await ver(0)).toMatchObject({ aula: false, convite: null });
    await recusou(await responder(chaves[0]!, m.id, "comecou"));
    await mandar({ acao: "comecar", semana: 1 });
    expect((await ver(0)).convite).toBeNull();
  });

  test("começar e encerrar no mesmo instante: ou entrou antes, ou é recusado", async () => {
    for (let i = 0; i < 6; i++) {
      const m = await abrir();
      const [r] = await Promise.all([pedir(chaves[0]!, m.id), mandar({ acao: "encerrar", sessao })]);
      expect([200, 404]).toContain(r!.status);
      expect(await t.banco.pedidoAjuda.count({ where: { atendidoEm: null, canceladoEm: null } }), "nenhum pedido sobra aberto depois do fim").toBe(0);
    }
  });

  test("só recebe quem é da turma, com a conta ativa, a senha trocada e a chave valendo", async () => {
    const m = await abrir();
    const molde = await t.banco.user.findUniqueOrThrow({ where: { email: "molde@exemplo.test" } });
    const curso = t.turma.courseId;
    const deFora = await t.banco.user.create({ data: { nome: "De Outra Turma", email: "fora@exemplo.test", senhaHash: molde.senhaHash } });
    const outroProf = await t.banco.user.create({ data: { nome: "Outro Professor", email: "outro@exemplo.test", senhaHash: molde.senhaHash, papel: "INSTRUTOR" } });
    await t.banco.cohort.create({ data: { nome: "Outra turma", courseId: curso, instrutorId: outroProf.id, situacao: "EM_ANDAMENTO", membros: { create: { userId: deFora.id } }, encontros: { create: { ordem: 1, data: new Date() } } } });
    const inventado = await responder(chaves[0]!, "clnaoexiste000000000", "comecou");
    const recusa = [inventado.status, await inventado.text()];
    const semNada = async (chave: string, nome: string) => {
      expect(await (await codey(chave)).json(), nome).toEqual({ versao: 1, tipo: "aula", aula: false, convite: null });
      for (const r of [await responder(chave, m.id, "comecou"), await pedir(chave, m.id), await cancelar(chave, m.id)]) expect([r.status, await r.text()], nome).toEqual(recusa);
    };
    await semNada(await chaveNova(deFora.id, "x"), "outra turma");
    await semNada(await chaveNova(outroProf.id, "x"), "outro professor");
    await semNada(await chaveNova(t.professor.id, "x"), "o próprio professor não é aluno");

    await responder(chaves[4]!, m.id, "comecou");
    await pedir(chaves[4]!, m.id);
    const membro = await t.banco.cohortMember.findFirstOrThrow({ where: { userId: t.alunos[4]!.id } });
    await t.banco.cohortMember.delete({ where: { id: membro.id } });
    await semNada(chaves[4]!, "ex-membro");
    expect(await linhaDe(4), "ex-membro sai do painel, com o pedido").toBeUndefined();
    await t.banco.cohortMember.create({ data: { userId: t.alunos[4]!.id, cohortId: t.turma.id } });

    const porta = async (chave: string, status: number, nome: string) => {
      for (const r of [await codey(chave), await responder(chave, m.id, "comecou"), await pedir(chave, m.id)]) {
        expect(r.status, nome).toBe(status);
        expect(await r.text(), nome).not.toContain(missaoId);
      }
    };
    await t.banco.user.update({ where: { id: t.alunos[3]!.id }, data: { situacao: "SUSPENSO" } });
    await porta(chaves[3]!, 403, "suspenso");
    expect(await linhaDe(3)).toBeUndefined();
    await t.banco.user.update({ where: { id: t.alunos[3]!.id }, data: { situacao: "ATIVO", precisaTrocarSenha: true } });
    await porta(chaves[3]!, 403, "senha provisória");
    await t.banco.user.update({ where: { id: t.alunos[3]!.id }, data: { precisaTrocarSenha: false } });
    const usada = await chaveNova(t.alunos[2]!.id, "x");
    expect((await codey(usada)).status).toBe(200);
    await t.banco.dispositivo.updateMany({ where: { nomePc: "x", userId: t.alunos[2]!.id }, data: { revogadoEm: new Date(), revogadoMotivo: "aluno" } });
    await porta(usada, 401, "chave revogada");
    await porta(`fcd_${"a".repeat(43)}`, 401, "chave inventada");
    expect((await rede().pedir("/api/codey/aula")).status).toBe(401);
    expect(await t.banco.conviteMissao.count({ where: { userId: { in: [deFora.id, outroProf.id, t.professor.id, t.alunos[3]!.id] } } })).toBe(0);
  });

  test("a sala inteira pergunta pelo mesmo endereço; um computador sozinho tem limite", async () => {
    await abrir();
    const r = await Promise.all(Array.from({ length: 120 }, () => codey(chaves[2]!)));
    expect(r.filter((x) => x.status === 429).length).toBeGreaterThan(0);
    expect((await codey(chaves[1]!)).status, "o vizinho continua").toBe(200);
  });
});
