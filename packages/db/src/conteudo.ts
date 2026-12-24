// Conteúdo do curso: lê conteudo/semanas, valida tudo e grava no curso `fun-code`.
// Missão e exercício usam os contratos. Semana e lição só existem no portal, por isso o esquema está aqui.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { exercicio, idExercicio, idMissao, missao, type Exercicio, type Missao } from "@funcode/contratos";
import type { Prisma, PrismaClient, TipoExercicio } from "@prisma/client";
import { z } from "zod";
import { lerSemana, montarRoteiro, type Plano, type Slide } from "./roteiro";

export type { Exercicio, Missao };

export const PASTA_DO_CONTEUDO = fileURLToPath(new URL("../../../conteudo/semanas", import.meta.url));
export const SLUG_DO_CURSO = "fun-code";

const curto = z.string().trim().min(1).max(160);
const longo = z.string().trim().min(1).max(2000);
const idLicao = z.string().regex(/^s(0[1-9]|1[0-2])-l[1-9][0-9]?$/, "Use o formato s01-l1");

/** Nos textos valem só **negrito** e `código`. Não há HTML: a tela monta cada bloco. */
export const bloco = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("titulo"), texto: curto }),
  z.strictObject({ tipo: z.literal("texto"), texto: longo }),
  z.strictObject({ tipo: z.literal("lista"), itens: z.array(longo).min(2).max(12), numerada: z.boolean().optional() }),
  z.strictObject({ tipo: z.literal("codigo"), linguagem: z.enum(["html", "css", "js", "terminal"]), codigo: z.string().min(1).max(4000) }),
  z.strictObject({ tipo: z.literal("dica"), texto: longo }),
  z.strictObject({ tipo: z.literal("pedido"), titulo: curto, texto: longo }),
  z.strictObject({ tipo: z.literal("exercicio"), id: idExercicio }),
  z.strictObject({ tipo: z.literal("missao"), id: idMissao }),
]);

export const licao = z.strictObject({
  id: idLicao,
  titulo: curto,
  subtitulo: curto,
  minutos: z.int().min(1).max(120),
  blocos: z.array(bloco).min(1).max(60),
});

export const semana = z.strictObject({
  numero: z.int().min(1).max(12),
  titulo: curto,
  projeto: longo,
  entrega: longo,
  objetivos: z.array(longo).min(1).max(8),
  /** Na ordem em que aparecem. Vazio: a semana fica fechada. */
  licoes: z.array(idLicao).max(20),
});

const parada = z.union([
  z.enum(["abertura", "objetivos", "intervalo", "pratica", "exercicios", "pronto"]),
  z.strictObject({ teoria: curto }),
  z.strictObject({ licao: idLicao, secao: curto }),
  z.strictObject({ votacao: idExercicio }),
  z.strictObject({ missao: idMissao }),
  z.strictObject({ facaAgora: curto }),
]);
/** `aula.json`: a ordem dos slides em cada momento da aula presencial. */
export const plano = z.strictObject({ momentos: z.array(z.strictObject({ nome: curto, slides: z.array(parada).min(1).max(20) })).min(1).max(20) });

export type Bloco = z.infer<typeof bloco>;
export type Licao = z.infer<typeof licao>;
export type SemanaLida = Omit<z.infer<typeof semana>, "licoes"> & { licoes: Licao[]; exercicios: Exercicio[]; missoes: Missao[]; roteiro: Slide[] };

export class ErroDeConteudo extends Error {
  constructor(public erros: string[]) {
    super(`Conteúdo inválido. Nada foi gravado.\n${erros.join("\n")}`);
    this.name = "ErroDeConteudo";
  }
}

/** Lê e confere os arquivos das 12 semanas. Junta todos os erros, com o arquivo e o campo de cada um. */
export function lerConteudo(pasta = PASTA_DO_CONTEUDO): SemanaLida[] {
  const erros: string[] = [];
  const semanas: SemanaLida[] = [];
  const vistos = new Set<string>();

  for (let numero = 1; numero <= 12; numero++) {
    const nn = String(numero).padStart(2, "0");
    const nome = (arquivo: string) => `conteudo/semanas/${nn}/${arquivo}`;
    const erro = (arquivo: string, campo: string, mensagem: string) => erros.push(`${nome(arquivo)}: ${campo}: ${mensagem}`);
    const ler = <T>(arquivo: string, esquema: z.ZodType<T>): T | undefined => {
      let bruto: unknown;
      try {
        bruto = JSON.parse(readFileSync(path.join(pasta, nn, arquivo), "utf8"));
      } catch (e) {
        const falta = (e as NodeJS.ErrnoException).code === "ENOENT";
        erro(arquivo, "(arquivo)", falta ? "não encontrado" : `não é um JSON válido: ${(e as Error).message}`);
        return;
      }
      const r = esquema.safeParse(bruto);
      if (r.success) return r.data;
      for (const i of r.error.issues) erro(arquivo, i.path.join(".") || "(raiz)", i.message);
    };
    const unico = (arquivo: string, id: string) => {
      if (!id.startsWith(`s${nn}-`)) erro(arquivo, "id", `"${id}" não é da semana ${numero}`);
      if (vistos.has(id)) erro(arquivo, "id", `"${id}" está repetido`);
      vistos.add(id);
    };

    let arquivos: string[];
    try {
      arquivos = readdirSync(path.join(pasta, nn)).sort();
    } catch {
      erro("semana.json", "(arquivo)", "não encontrado");
      continue;
    }
    const cabeca = ler("semana.json", semana);
    if (cabeca && cabeca.numero !== numero) erro("semana.json", "numero", `esperado ${numero}`);
    const exercicios = arquivos.includes("exercicios.json") ? (ler("exercicios.json", z.array(exercicio).max(60)) ?? []) : [];
    exercicios.forEach((e) => unico("exercicios.json", e.id));
    const missoes: Missao[] = [];
    const licoes = new Map<string, Licao>();
    for (const arquivo of arquivos) {
      if (["semana.json", "exercicios.json", "aula.json"].includes(arquivo)) continue;
      const m = /^missao-([1-9][0-9]?)\.json$/.exec(arquivo);
      if (m) {
        const lida = ler(arquivo, missao);
        if (!lida) continue;
        unico(arquivo, lida.id);
        if (lida.id !== `s${nn}-m${m[1]}`) erro(arquivo, "id", `o arquivo pede "s${nn}-m${m[1]}"`);
        lida.exercicios.forEach((id, i) => {
          if (!exercicios.some((e) => e.id === id)) erro(arquivo, `exercicios.${i}`, `não existe o exercício "${id}"`);
        });
        missoes.push(lida);
      } else if (/-l[0-9]+\.json$/.test(arquivo)) {
        const lida = ler(arquivo, licao);
        if (!lida) continue;
        unico(arquivo, lida.id);
        if (arquivo !== `${lida.id}.json`) erro(arquivo, "id", `o arquivo deveria se chamar "${lida.id}.json"`);
        licoes.set(lida.id, lida);
      } else {
        erro(arquivo, "(arquivo)", "nome não reconhecido");
      }
    }
    if (!cabeca) continue;

    const usados = new Set<string>();
    for (const l of licoes.values()) {
      l.blocos.forEach((b, i) => {
        if (b.tipo === "missao" && !missoes.some((m) => m.id === b.id)) erro(`${l.id}.json`, `blocos.${i}.id`, `não existe a missão "${b.id}"`);
        if (b.tipo !== "exercicio") return;
        if (!exercicios.some((e) => e.id === b.id)) erro(`${l.id}.json`, `blocos.${i}.id`, `não existe o exercício "${b.id}"`);
        if (usados.has(b.id)) erro(`${l.id}.json`, `blocos.${i}.id`, `o exercício "${b.id}" aparece duas vezes`);
        usados.add(b.id);
      });
      if (!cabeca.licoes.includes(l.id)) erro("semana.json", "licoes", `falta listar "${l.id}"`);
    }
    for (const e of exercicios) if (!usados.has(e.id)) erro("exercicios.json", e.id, "nenhuma lição usa este exercício");
    const naOrdem = cabeca.licoes.flatMap((id, i) => {
      const l = licoes.get(id);
      if (!l && !arquivos.includes(`${id}.json`)) erro("semana.json", `licoes.${i}`, `não existe o arquivo "${id}.json"`);
      return l ? [l] : [];
    });
    if (new Set(cabeca.licoes).size !== cabeca.licoes.length) erro("semana.json", "licoes", "lição repetida");

    // Os slides saem do NN.md e, se houver, seguem a ordem do aula.json.
    const daAula = arquivos.includes("aula.json") ? (ler("aula.json", plano) as Plano | undefined) : null;
    let md = "";
    try {
      md = readFileSync(path.join(pasta, `${nn}.md`), "utf8");
    } catch {
      erros.push(`conteudo/semanas/${nn}.md: (arquivo): não encontrado`);
    }
    const doRoteiro = (mensagem: string) => erros.push(`conteudo/semanas/${nn}.md (slides): ${mensagem}`);
    const roteiro = md && daAula !== undefined ? montarRoteiro(lerSemana(numero, md, doRoteiro), { licoes: naOrdem, exercicios, missoes }, daAula, doRoteiro) : [];
    semanas.push({ ...cabeca, licoes: naOrdem, exercicios, missoes, roteiro });
  }
  if (erros.length) throw new ErroDeConteudo(erros);
  return semanas;
}

/** JSON com as chaves em ordem: o banco (jsonb) não guarda a ordem do arquivo. */
const estavel = (v: unknown) =>
  JSON.stringify(v, (_, x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

const mudou = (atual: object, novo: object) => Object.entries(novo).some(([k, v]) => estavel((atual as Record<string, unknown>)[k]) !== estavel(v));

const TIPO: Record<Exercicio["tipo"], TipoExercicio> = {
  "caca-ao-erro": "CACA_AO_ERRO",
  "preveja-o-resultado": "PREVEJA_O_RESULTADO",
  complete: "COMPLETE",
  ordene: "ORDENE",
};

/** O que decide se uma resposta está certa. */
const gabarito = (e: Exercicio) => estavel([e.tipo, "linhaErrada" in e ? [e.codigo, e.linhaErrada] : e.tipo === "ordene" ? e.itens : e.correta]);

/** Resposta e passo guardados apontam para a versão: o que vale para eles não muda sem versão nova. */
function conferirVersao(arquivo: string, antes: { versao: number; regra: string }, depois: { versao: number; regra: string }) {
  if (depois.versao < antes.versao) throw new ErroDeConteudo([`${arquivo}: versao: é ${depois.versao}, mas o banco já tem a ${antes.versao}`]);
  if (depois.versao === antes.versao && depois.regra !== antes.regra) throw new ErroDeConteudo([`${arquivo}: versao: a resposta ou a prova mudou, suba a versão`]);
}

/**
 * Grava tudo em uma transação e só escreve o que mudou. Nada é apagado: o que saiu dos arquivos é arquivado,
 * e o progresso dos alunos continua ligado. O curso só é publicado quando pedido.
 */
export async function gravarConteudo(banco: PrismaClient, semanas: SemanaLida[], { publicar = false } = {}) {
  return banco.$transaction(
    async (db) => {
      let mudancas = 0;
      const fixo = { titulo: "Fun Code", descricao: "Criar aplicativos e jogos com IA." };
      let curso = await db.course.findUnique({ where: { slug: SLUG_DO_CURSO } });
      if (!curso) {
        curso = await db.course.create({ data: { slug: SLUG_DO_CURSO, ...fixo } });
        mudancas++;
      }
      if (publicar && !curso.publicado) {
        await db.course.update({ where: { id: curso.id }, data: { publicado: true } });
        mudancas++;
      }

      const modulos = new Map<number, string>();
      for (const s of semanas) {
        const dados = { titulo: s.titulo, descricao: s.entrega, projeto: s.projeto, objetivos: s.objetivos, extra: false };
        const atual = await db.module.findUnique({ where: { courseId_ordem: { courseId: curso.id, ordem: s.numero } } });
        if (!atual) {
          const criado = await db.module.create({ data: { id: `s${String(s.numero).padStart(2, "0")}`, courseId: curso.id, ordem: s.numero, ...dados } });
          modulos.set(s.numero, criado.id);
          mudancas++;
          continue;
        }
        modulos.set(s.numero, atual.id);
        if (mudou(atual, dados)) {
          await db.module.update({ where: { id: atual.id }, data: dados });
          mudancas++;
        }
      }

      const licoes = semanas.flatMap((s) =>
        s.licoes.map((l, i) => ({
          id: l.id,
          dados: {
            moduleId: modulos.get(s.numero)!,
            ordem: i + 1,
            titulo: l.titulo,
            subtitulo: l.subtitulo,
            tempoEstimado: l.minutos,
            conteudo: { blocos: l.blocos } as Prisma.InputJsonValue,
            arquivada: false,
          },
        })),
      );
      const antigas = await db.lesson.findMany({ where: { OR: [{ moduleId: { in: [...modulos.values()] } }, { id: { in: licoes.map((l) => l.id) } }] } });
      // (moduleId, ordem) é único: quem sai ou troca de lugar vai primeiro para um número negativo livre.
      let livre = Math.min(0, ...antigas.map((a) => a.ordem));
      for (const antiga of antigas) {
        const nova = licoes.find((l) => l.id === antiga.id)?.dados;
        if (!nova && antiga.arquivada) continue;
        if (nova && nova.moduleId === antiga.moduleId && nova.ordem === antiga.ordem) continue;
        await db.lesson.update({ where: { id: antiga.id }, data: nova ? { ordem: --livre } : { ordem: --livre, arquivada: true } });
        mudancas++;
      }
      for (const { id, dados } of licoes) {
        const atual = await db.lesson.findUnique({ where: { id } });
        if (!atual) await db.lesson.create({ data: { id, ...dados } });
        else if (mudou(atual, dados)) await db.lesson.update({ where: { id }, data: dados });
        else continue;
        mudancas++;
      }

      const exercicios = semanas.flatMap((s) =>
        s.exercicios.map((e) => {
          const dona = s.licoes.find((l) => l.blocos.some((b) => b.tipo === "exercicio" && b.id === e.id))!;
          const ordem = dona.blocos.flatMap((b) => (b.tipo === "exercicio" ? [b.id] : [])).indexOf(e.id) + 1;
          return { e, arquivo: `conteudo/semanas/${String(s.numero).padStart(2, "0")}/exercicios.json: ${e.id}`, dados: { lessonId: dona.id, versao: e.versao, tipo: TIPO[e.tipo], conteudo: e as Prisma.InputJsonValue, ordem, arquivado: false } };
        }),
      );
      for (const { e, arquivo, dados } of exercicios) {
        const atual = await db.exercise.findUnique({ where: { id: e.id } });
        if (!atual) await db.exercise.create({ data: { id: e.id, ...dados } });
        else {
          const antes = atual.conteudo as unknown as Exercicio;
          conferirVersao(arquivo, { versao: atual.versao, regra: gabarito(antes) }, { versao: e.versao, regra: gabarito(e) });
          if (!mudou(atual, dados)) continue;
          await db.exercise.update({ where: { id: e.id }, data: dados });
        }
        mudancas++;
      }
      mudancas += (await db.exercise.updateMany({ where: { id: { notIn: exercicios.map((x) => x.e.id) }, arquivado: false }, data: { arquivado: true } })).count;

      const missoes = semanas.flatMap((s) => s.missoes);
      const provas = (m: Missao) => estavel(m.passos.map((p) => p.prova));
      for (const m of missoes) {
        const [, numero, ordem] = /^s(\d\d)-m(\d+)$/.exec(m.id)!;
        const dados = { versao: m.versao, semana: Number(numero), ordem: Number(ordem), conteudo: m as Prisma.InputJsonValue, arquivada: false };
        const atual = await db.missao.findUnique({ where: { id: m.id } });
        if (!atual) await db.missao.create({ data: { id: m.id, ...dados } });
        else {
          conferirVersao(`conteudo/semanas/${numero}/missao-${ordem}.json`, { versao: atual.versao, regra: provas(atual.conteudo as unknown as Missao) }, { versao: m.versao, regra: provas(m) });
          if (!mudou(atual, dados)) continue;
          await db.missao.update({ where: { id: m.id }, data: dados });
        }
        mudancas++;
      }
      mudancas += (await db.missao.updateMany({ where: { id: { notIn: missoes.map((m) => m.id) }, arquivada: false }, data: { arquivada: true } })).count;

      // Um roteiro gravado nunca muda: aula em andamento e resumo apontam para ele. Mudou o texto, nasce outro e o
      // anterior só deixa de ser o da vez.
      let slides = 0;
      for (const s of semanas) {
        slides += s.roteiro.length;
        const titulo = `Semana ${s.numero}: ${s.titulo}`;
        const passos = s.roteiro.map((p, i) => ({ ordem: i + 1, titulo: p.titulo, blocos: JSON.parse(JSON.stringify(p)) as Prisma.InputJsonValue }));
        const daVez = await db.lessonScript.findFirst({
          where: { courseId: curso.id, ordem: s.numero, ativo: true, meetingId: null },
          include: { passos: { orderBy: { ordem: "asc" }, select: { ordem: true, titulo: true, blocos: true } } },
        });
        if (daVez && daVez.titulo === titulo && estavel(daVez.passos) === estavel(passos)) continue;
        await db.lessonScript.updateMany({ where: { courseId: curso.id, ordem: s.numero, ativo: true, meetingId: null }, data: { ativo: false } });
        await db.lessonScript.create({ data: { courseId: curso.id, ordem: s.numero, titulo, passos: { create: passos } } });
        mudancas++;
      }

      return { mudancas, semanas: semanas.length, licoes: licoes.length, exercicios: exercicios.length, missoes: missoes.length, slides };
    },
    { timeout: 60_000, maxWait: 10_000 },
  );
}
