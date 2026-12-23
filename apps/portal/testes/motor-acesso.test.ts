import { describe, expect, test } from "vitest";
import { calcularAcesso, podeVerCurso, podeVerModulo, type AlunoParaAcesso, type AssinaturaParaAcesso } from "../src/lib/motor-acesso";

const HOJE = new Date("2026-06-15T12:00:00Z");
const DEPOIS = new Date("2026-07-15T12:00:00Z");
const ANTES = new Date("2026-06-14T12:00:00Z");

function assinatura(extra: Partial<AssinaturaParaAcesso> = {}, modulos?: string[]): AssinaturaParaAcesso {
  return {
    id: "s",
    status: "ATIVA",
    cicloFimEm: DEPOIS,
    semExpiracao: false,
    plano: {
      id: "p",
      nome: "Plano",
      cursos: [{ courseId: "c", abrangencia: modulos ? "MODULOS_ESPECIFICOS" : "CURSO_COMPLETO", moduleIds: modulos ?? [] }],
    },
    ...extra,
  };
}
const aluno = (assinaturas: AssinaturaParaAcesso[], extra: Partial<AlunoParaAcesso> = {}): AlunoParaAcesso => ({
  papel: "ALUNO",
  situacao: "ATIVO",
  assinaturas,
  ...extra,
});
const veCurso = (a: AlunoParaAcesso) => podeVerCurso(calcularAcesso(a, HOJE), "c").permitido;

describe("quem abre o quê", () => {
  test("sem assinatura não abre nada", () => expect(veCurso(aluno([]))).toBe(false));
  test("assinatura em dia abre", () => expect(veCurso(aluno([assinatura()]))).toBe(true));
  test.each(["PENDENTE", "SUSPENSA", "EXPIRADA"] as const)("%s não abre", (status) =>
    expect(veCurso(aluno([assinatura({ status })]))).toBe(false),
  );
  test.each(["CANCELADA", "INADIMPLENTE"] as const)("%s vale até o fim do ciclo pago", (status) => {
    expect(veCurso(aluno([assinatura({ status })]))).toBe(true);
    expect(veCurso(aluno([assinatura({ status, cicloFimEm: ANTES })]))).toBe(false);
  });
  test("prazo vencido ou sem prazo calculado não abre; vitalício abre", () => {
    expect(veCurso(aluno([assinatura({ cicloFimEm: ANTES })]))).toBe(false);
    expect(veCurso(aluno([assinatura({ cicloFimEm: null })]))).toBe(false);
    expect(veCurso(aluno([assinatura({ cicloFimEm: null, semExpiracao: true })]))).toBe(true);
  });
  test("conta suspensa não abre nem com assinatura", () =>
    expect(veCurso(aluno([assinatura()], { situacao: "SUSPENSO" }))).toBe(false));
  test("admin e instrutor veem tudo", () => {
    expect(veCurso(aluno([], { papel: "ADMIN" }))).toBe(true);
    expect(veCurso(aluno([], { papel: "INSTRUTOR" }))).toBe(true);
  });
  test("plano de módulos abre só os listados, e soma com outro plano", () => {
    const parcial = calcularAcesso(aluno([assinatura({}, ["m1"])]), HOJE);
    expect(podeVerModulo(parcial, "c", "m1").permitido).toBe(true);
    expect(podeVerModulo(parcial, "c", "m2").permitido).toBe(false);
    const soma = calcularAcesso(aluno([assinatura({}, ["m1"]), assinatura({}, ["m2"])]), HOJE);
    expect(podeVerModulo(soma, "c", "m2").permitido).toBe(true);
    expect(veCurso(aluno([assinatura({}, [])]))).toBe(false);
  });
  test("módulo extra não vem com o curso completo: só comprado", () => {
    const sem = calcularAcesso(aluno([assinatura()]), HOJE);
    const com = calcularAcesso(aluno([assinatura()], { modulosExtras: ["x"] }), HOJE);
    expect(podeVerModulo(sem, "c", "x", true).permitido).toBe(false);
    expect(podeVerModulo(com, "c", "x", true).permitido).toBe(true);
  });
});
