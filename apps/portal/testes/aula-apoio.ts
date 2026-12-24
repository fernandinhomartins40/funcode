// Uma turma de verdade para a aula ao vivo: conteúdo carregado pelo seed, professor, alunos com conta e um encontro.
import { PrismaClient } from "@prisma/client";
import { gravarConteudo, lerConteudo } from "@funcode/db/conteudo";
import { expect } from "vitest";
import { navegadorDe, subirAmbiente } from "./ambiente";

export type Navegador = ReturnType<typeof navegadorDe>;
const SENHA = "senha-de-teste-123";

export async function montarTurma(quantos: number) {
  const amb = await subirAmbiente();
  const banco = new PrismaClient({ datasourceUrl: amb.env.DATABASE_URL });
  return {
    amb,
    banco,
    ...(await turmaEm(amb, banco, quantos)),
    parar: async () => {
      await banco.$disconnect();
      await amb.parar();
    },
  };
}

/** A mesma turma em um portal que já está de pé. */
export async function turmaEm(amb: { url: string }, banco: PrismaClient, quantos: number) {
  await gravarConteudo(banco, lerConteudo(), { publicar: true });
  await navegadorDe(amb.url, "molde").json("/api/cadastro", { nome: "Molde", email: "molde@exemplo.test", senha: SENHA, confirmarSenha: SENHA, maior: true });
  const { senhaHash } = await banco.user.findUniqueOrThrow({ where: { email: "molde@exemplo.test" } });
  const curso = await banco.course.findUniqueOrThrow({ where: { slug: "fun-code" } });
  const professor = await banco.user.create({ data: { nome: "Professora da Turma", email: "prof@exemplo.test", senhaHash, papel: "INSTRUTOR" } });
  const alunos = [];
  for (let i = 1; i <= quantos; i++) alunos.push(await banco.user.create({ data: { nome: `Aluno Numero ${i}`, email: `aluno${i}@exemplo.test`, senhaHash } }));
  const turma = await banco.cohort.create({
    data: {
      nome: "Turma de teste",
      courseId: curso.id,
      instrutorId: professor.id,
      situacao: "EM_ANDAMENTO",
      membros: { create: alunos.map((a) => ({ userId: a.id })) },
      encontros: { create: { ordem: 1, data: new Date() } },
    },
    include: { encontros: true },
  });
  // A sala inteira sai pelo mesmo endereço de rede.
  const entrar = async (email: string) => {
    const n = navegadorDe(amb.url, "203.0.113.7");
    expect(await n.entrar(email, SENHA), email).toBe(true);
    return n;
  };
  const encontro = turma.encontros[0]!.id;
  const comandoDe = (n: Navegador) => async (corpo: object) => {
    const r = await n.json(`/api/aula/${encontro}/professor`, corpo);
    expect(r.status, JSON.stringify(corpo)).toBe(200);
    return r.json();
  };
  return { encontro, turma, alunos, professor, entrar, comandoDe };
}
