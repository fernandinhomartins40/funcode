// Computadores do aluno: parear, revogar e o progresso que o Codey manda por HTTP.
// A chave nasce no PC e fica no cofre dele. Aqui só entra e só se guarda o resumo (SHA-256) dela.
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { chaveAparelho, enderecoDoRepositorio, enderecoPublicado, LETRAS_DO_CODIGO, lerCodigo, lerRepositorio, TAMANHO_DO_CODIGO, VALIDADE_DO_CODIGO_MS, type MensagemDoCodey, type ProjetoNoGithub, type ProjetoPublicado } from "@funcode/contratos";
import { prisma, type Prisma } from "@funcode/db";

export const MAXIMO_DE_COMPUTADORES = 5;
/** Códigos abertos ao mesmo tempo, somando todo mundo. Só barra abuso. */
const MAXIMO_DE_PAREAMENTOS = 2000;
const GUARDAR_REGISTRO_MS = 180 * 24 * 60 * 60_000;
/** A ponte grava o contato a cada 30 segundos. */
const CONTATO_RECENTE_MS = 75_000;

const resumo = (s: string) => createHash("sha256").update(s).digest("hex");
/** Com o segredo do portal: oito letras sozinhas seriam descobertas por tentativa em uma cópia do banco. */
const resumoDoCodigo = (codigo: string) => createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`parear:${codigo}`).digest("hex");
const sortear = () => Array.from({ length: TAMANHO_DO_CODIGO }, () => LETRAS_DO_CODIGO[randomInt(LETRAS_DO_CODIGO.length)]).join("");
const repetido = (e: unknown) => (e as { code?: string } | null)?.code === "P2002";

/** A chave do cabeçalho `Authorization`, ou nulo se não tem a forma de uma. */
export function chaveDe(req: Request): string | null {
  const chave = /^Bearer (\S+)$/.exec(req.headers.get("authorization") ?? "")?.[1];
  return chaveAparelho.safeParse(chave).success ? chave! : null;
}

/** O Codey pede um código para mostrar na tela dele. Nulo: há pedidos demais ou a chave já foi usada. */
export async function abrirPareamento(nomePc: string, chaveHash: string): Promise<{ codigo: string; expiraEm: Date } | null> {
  const agora = Date.now();
  await prisma.pareamento.deleteMany({ where: { expiraEm: { lt: new Date(agora) } } });
  await prisma.registroPonte.deleteMany({ where: { criadoEm: { lt: new Date(agora - GUARDAR_REGISTRO_MS) } } });
  if (await prisma.dispositivo.findUnique({ where: { chaveHash }, select: { id: true } })) return null;
  if ((await prisma.pareamento.count()) >= MAXIMO_DE_PAREAMENTOS) return null;
  const expiraEm = new Date(agora + VALIDADE_DO_CODIGO_MS);
  for (let i = 0; i < 3; i++) {
    const codigo = sortear();
    const dados = { codigoHash: resumoDoCodigo(codigo), nomePc, expiraEm };
    try {
      // Pedir de novo com a mesma chave troca o código: o antigo deixa de valer.
      await prisma.pareamento.upsert({ where: { chaveHash }, create: { chaveHash, ...dados }, update: dados });
      return { codigo, expiraEm };
    } catch (e) {
      if (!repetido(e)) throw e;
    }
  }
  return null;
}

/**
 * Identificador opaco e estável da conta, para o Codey não mandar o passo de uma pessoa para a conta de outra.
 * Não é o id do banco, o e-mail nem o nome, e sozinho não dá acesso a nada.
 */
export const contaOpaca = (userId: string): string => createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`conta:${userId}`).digest("base64url");

/** O que o Codey pergunta enquanto mostra o código. */
export async function situacaoDoPareamento(chave: string): Promise<{ situacao: "pareado"; nome: string; conta: string } | { situacao: "esperando" | "vencido" | "revogado" }> {
  const chaveHash = resumo(chave);
  const d = await prisma.dispositivo.findUnique({ where: { chaveHash }, select: { userId: true, revogadoEm: true, user: { select: { nome: true } } } });
  if (d) return d.revogadoEm ? { situacao: "revogado" } : { situacao: "pareado", nome: d.user.nome.split(" ")[0]!, conta: contaOpaca(d.userId) };
  const p = await prisma.pareamento.findUnique({ where: { chaveHash }, select: { expiraEm: true } });
  return { situacao: p && p.expiraEm.getTime() > Date.now() ? "esperando" : "vencido" };
}

export type Pareado = { ok: true; nomePc: string; pedidoEm: Date } | { ok: false; motivo: "codigo" | "limite" | "conta" };

/** Sem `confirmado`, só mostra de que computador é o código. Com ele, conecta e gasta o código. */
export async function parear(eu: { id: string; sessaoId: string }, digitado: string, confirmado: boolean): Promise<Pareado> {
  const codigo = lerCodigo(digitado);
  if (!codigo) return { ok: false, motivo: "codigo" };
  const onde = { codigoHash: resumoDoCodigo(codigo), expiraEm: { gt: new Date() } };
  return prisma.$transaction(async (tx) => {
    // Trava a pessoa: dois códigos juntos não passam do limite, e uma troca de senha em andamento termina antes.
    const [conta] = await tx.$queryRaw<{ situacao: string }[]>`SELECT "situacao"::text FROM "users" WHERE "id" = ${eu.id} FOR UPDATE`;
    const sessao = await tx.session.count({ where: { id: eu.sessaoId, userId: eu.id } });
    if (conta?.situacao !== "ATIVO" || !sessao) return { ok: false, motivo: "conta" };
    const p = await tx.pareamento.findFirst({ where: onde });
    if (!p) return { ok: false, motivo: "codigo" };
    if ((await tx.dispositivo.count({ where: { userId: eu.id, revogadoEm: null } })) >= MAXIMO_DE_COMPUTADORES) return { ok: false, motivo: "limite" };
    if (confirmado) {
      // Duas pessoas com o mesmo código: só quem apagar a linha fica com ele.
      if ((await tx.pareamento.deleteMany({ where: { id: p.id, ...onde } })).count !== 1) return { ok: false, motivo: "codigo" };
      const d = await tx.dispositivo.create({ data: { userId: eu.id, nomePc: p.nomePc, chaveHash: p.chaveHash } });
      await tx.registroPonte.create({ data: { userId: eu.id, dispositivoId: d.id, acao: "parear" } });
    }
    return { ok: true, nomePc: p.nomePc, pedidoEm: p.criadoEm };
  });
}

/** Vale na hora: o banco avisa a ponte, que derruba a conexão. O registro também é gravado pelo banco. */
export async function revogar(onde: Prisma.DispositivoWhereInput, motivo: "aluno" | "pc"): Promise<boolean> {
  const { count } = await prisma.dispositivo.updateMany({ where: { ...onde, revogadoEm: null }, data: { revogadoEm: new Date(), revogadoMotivo: motivo } });
  return count > 0;
}
export const revogarPelaChave = (chave: string) => revogar({ chaveHash: resumo(chave) }, "pc");

/** Guarda das rotas do Codey: quem é o dono da chave. Nulo sem chave, com chave errada ou revogada. */
export async function exigirAparelho(req: Request): Promise<{ id: string; userId: string; suspenso: boolean; senhaProvisoria: boolean } | null> {
  const chave = chaveDe(req);
  if (!chave) return null;
  const chaveHash = resumo(chave);
  const d = await prisma.dispositivo.findUnique({ where: { chaveHash }, select: { id: true, userId: true, chaveHash: true, revogadoEm: true, user: { select: { situacao: true, precisaTrocarSenha: true } } } });
  if (!d || d.revogadoEm || !timingSafeEqual(Buffer.from(d.chaveHash), Buffer.from(chaveHash))) return null;
  return { id: d.id, userId: d.userId, suspenso: d.user.situacao === "SUSPENSO", senhaProvisoria: d.user.precisaTrocarSenha };
}

export type ResultadoDoPasso = "gravado" | "repetido" | "data-no-futuro" | "missao-desconhecida" | "passo-invalido" | "projetos-demais";
/** A regra mora em uma função do banco, a mesma que a ponte usa. */
export async function registrarPasso(userId: string, m: Extract<MensagemDoCodey, { tipo: "passo-feito" }>): Promise<ResultadoDoPasso> {
  const [linha] = await prisma.$queryRaw<{ r: ResultadoDoPasso }[]>`
    SELECT "ponte_registrar_passo"(${userId}, ${m.projeto}, ${m.missao.id}, ${m.missao.versao}::int, ${m.missao.passo}::int, ${m.comGuia}, ${m.feitoEm}::timestamptz) AS r`;
  return linha!.r;
}

export async function passosFeitos(userId: string, projeto?: string) {
  const linhas = await prisma.progressoMissao.findMany({
    where: { userId, feitoEm: { not: null }, ...(projeto && { projeto: { nome: projeto } }) },
    select: { missaoId: true, versao: true, passo: true, comGuia: true, feitoEm: true, projeto: { select: { nome: true } } },
    orderBy: { feitoEm: "desc" },
    take: 2000,
  });
  return linhas.map((l) => ({ projeto: l.projeto.nome, missao: { id: l.missaoId, versao: l.versao, passo: l.passo }, comGuia: l.comGuia, feitoEm: l.feitoEm }));
}

/** Entrada da tela na ponte: vale uma vez, por 30 segundos, e só enquanto a sessão existir. */
export async function criarBilhete(sessaoId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await prisma.bilhetePonte.deleteMany({ where: { expiraEm: { lt: new Date() } } });
  await prisma.bilhetePonte.create({ data: { tokenHash: resumo(token), sessaoId, expiraEm: new Date(Date.now() + 30_000) } });
  return token;
}

export const estaLigado = (d: { ultimoContatoEm: Date | null; desligadoEm: Date | null }, agora = Date.now()): boolean =>
  !!d.ultimoContatoEm && agora - d.ultimoContatoEm.getTime() < CONTATO_RECENTE_MS && (!d.desligadoEm || d.desligadoEm < d.ultimoContatoEm);

export async function computadoresDe(userId: string) {
  const linhas = await prisma.dispositivo.findMany({
    where: { userId, revogadoEm: null },
    select: { id: true, nomePc: true, criadoEm: true, ultimoContatoEm: true, desligadoEm: true },
    orderBy: { criadoEm: "asc" },
  });
  return linhas.map(({ desligadoEm, ...d }) => ({ ...d, ligado: estaLigado({ ...d, desligadoEm }) }));
}

/** Os últimos acontecimentos, com o nome do computador, mesmo já desconectado. */
export async function atividadeDe(userId: string) {
  const linhas = await prisma.registroPonte.findMany({ where: { userId }, orderBy: { criadoEm: "desc" }, take: 6, select: { id: true, dispositivoId: true, acao: true, tipo: true, criadoEm: true } });
  const nomes = await prisma.dispositivo.findMany({ where: { userId, id: { in: linhas.flatMap((l) => l.dispositivoId ?? []) } }, select: { id: true, nomePc: true } });
  return linhas.map((l) => ({ ...l, nomePc: nomes.find((n) => n.id === l.dispositivoId)?.nomePc ?? "Computador" }));
}

/** O link do repositório num projeto que o aluno já tem. Devolve false se ele não existe. */
export async function guardarRepositorio(userId: string, m: ProjetoNoGithub): Promise<boolean> {
  return (await prisma.projetoAluno.updateMany({ where: { userId, nome: m.projeto }, data: { linkGithub: m.github } })).count > 0;
}

/** O link do site publicado, ou nulo quando ele saiu do ar. Devolve false se o projeto não existe. */
export async function guardarPublicado(userId: string, m: ProjetoPublicado): Promise<boolean> {
  return (await prisma.projetoAluno.updateMany({ where: { userId, nome: m.projeto }, data: { linkPublicado: m.endereco } })).count > 0;
}

export type LinksDoProjeto = { id: string; nome: string; github: string | null; noAr: string | null };
/** Os links dos projetos da própria pessoa. Conferidos de novo pelos contratos: o que não vale não vira link. */
export async function linksDosProjetos(userId: string): Promise<LinksDoProjeto[]> {
  const linhas = await prisma.projetoAluno.findMany({
    where: { userId, OR: [{ linkGithub: { not: null } }, { linkPublicado: { not: null } }] },
    select: { id: true, nome: true, linkGithub: true, linkPublicado: true },
    orderBy: { atualizadoEm: "desc" },
    take: 20,
  });
  return linhas
    .map((p) => {
      const r = lerRepositorio(p.linkGithub);
      return { id: p.id, nome: p.nome, github: r && enderecoDoRepositorio(r), noAr: enderecoPublicado.safeParse(p.linkPublicado).data ?? null };
    })
    .filter((p) => p.github || p.noAr);
}
