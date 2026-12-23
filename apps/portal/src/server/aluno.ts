import { acessoDoAluno } from "./acesso";
import { trilhaDo } from "./trilha";

// Monta o que as telas do aluno mostram. Quem chama já passou pela guarda.

export type Semana = {
  numero: number;
  estado: "feita" | "atual" | "aberta" | "fechada";
  modulo: Awaited<ReturnType<typeof trilhaDo>>[number]["modulos"][number] | null;
  feitas: number;
};

/** O curso tem 12 semanas (PLANO). As que ainda não foram publicadas aparecem fechadas. */
const SEMANAS = 12;

export async function painelDoAluno(userId: string) {
  const [acesso, cursos] = await Promise.all([acessoDoAluno(userId), trilhaDo(userId)]);
  const curso = cursos[0] ?? null;
  const modulos = curso?.modulos.filter((m) => !m.extra) ?? [];
  const licoes = modulos.filter((m) => m.liberado).flatMap((m) => m.licoes);
  const proxima = licoes.find((l) => !l.concluida) ?? null;
  const total = Math.max(SEMANAS, ...modulos.map((m) => m.ordem));
  const semanas: Semana[] = Array.from({ length: total }, (_, i) => {
    const modulo = modulos.find((m) => m.ordem === i + 1) ?? null;
    const feitas = modulo?.licoes.filter((l) => l.concluida).length ?? 0;
    const temLicao = !!modulo?.liberado && modulo.licoes.length > 0;
    const estado = !temLicao
      ? "fechada"
      : feitas === modulo!.licoes.length
        ? "feita"
        : modulo!.licoes.some((l) => l.id === proxima?.id)
          ? "atual"
          : "aberta";
    return { numero: i + 1, estado, modulo, feitas };
  });
  const temAcesso = acesso.irrestrito || acesso.porCurso.size > 0;
  const situacao = acesso.contaSuspensa
    ? ("suspenso" as const)
    : !temAcesso
      ? ("sem-acesso" as const)
      : licoes.length === 0
        ? ("sem-conteudo" as const)
        : proxima
          ? ("em-curso" as const)
          : ("concluido" as const);
  return {
    situacao,
    cursos,
    curso,
    semanas,
    proxima,
    /** A semana em que está a próxima lição. */
    atual: semanas.find((s) => s.estado === "atual") ?? null,
    total: licoes.length,
    feitas: licoes.filter((l) => l.concluida).length,
  };
}
