/**
 * Motor de acesso: a fonte única de "o que esta pessoa pode abrir".
 *
 *     pessoa -> assinaturas -> planos -> cursos e módulos (+ módulos extras comprados)
 *
 * União, nunca interseção. O status diz se ainda há cobrança; o prazo diz até quando o que foi pago vale.
 * Sem banco, para ser testado direto. Não existe acesso gratuito nem prazo aberto por omissão.
 */

/* ============================================================
   ENTRADA
   ============================================================ */

export type StatusAssinatura =
  | "ATIVA"
  | "PENDENTE"
  | "INADIMPLENTE"
  | "SUSPENSA"
  | "CANCELADA"
  | "EXPIRADA";

export type Abrangencia = "CURSO_COMPLETO" | "MODULOS_ESPECIFICOS";

/** O que um plano libera de um curso. */
export type CursoDoPlano = {
  courseId: string;
  abrangencia: Abrangencia;
  /** Só vale quando a abrangência é MODULOS_ESPECIFICOS. */
  moduleIds: string[];
};

export type PlanoParaAcesso = {
  id: string;
  nome: string;
  cursos: CursoDoPlano[];
};

export type AssinaturaParaAcesso = {
  id: string;
  status: StatusAssinatura;
  /** Até quando o que já foi pago vale. Nulo = ainda não calculado. */
  cicloFimEm: Date | null;
  /** Vitalício ou cortesia permanente: ignora `cicloFimEm`. */
  semExpiracao: boolean;
  plano: PlanoParaAcesso;
};

export type AlunoParaAcesso = {
  /** ADMIN e INSTRUTOR veem tudo, para revisar antes de publicar. */
  papel: string;
  /** Conta suspensa não abre curso; o progresso fica. */
  situacao: string;
  assinaturas: AssinaturaParaAcesso[];
  /** Módulos pagos à parte que a pessoa comprou. */
  modulosExtras?: string[];
};

/* ============================================================
   VALIDADE DE UMA ASSINATURA
   ============================================================ */

export type MotivoInvalidez =
  | "aguardando-pagamento"
  | "suspensa"
  | "prazo-esgotado";

export type Validade =
  | { vale: true }
  | { vale: false; motivo: MotivoInvalidez };

/**
 * Esta assinatura dá acesso agora?
 *
 * A ordem das checagens é a regra de negócio:
 *
 * - PENDENTE nunca vale: escolher o plano não é pagar.
 * - SUSPENSA nunca vale: é decisão administrativa explícita.
 * - EXPIRADA nunca vale.
 * - CANCELADA e INADIMPLENTE valem ATÉ o fim do ciclo pago. Quem pagou o
 *   mês tem direito ao mês, mesmo tendo cancelado no dia seguinte —
 *   cortar na hora seria cobrar por um serviço não prestado.
 * - ATIVA vale, respeitado o prazo.
 */
export function assinaturaVale(
  a: AssinaturaParaAcesso,
  agora: Date = new Date(),
): Validade {
  if (a.status === "PENDENTE") return { vale: false, motivo: "aguardando-pagamento" };
  if (a.status === "SUSPENSA") return { vale: false, motivo: "suspensa" };
  if (a.status === "EXPIRADA") return { vale: false, motivo: "prazo-esgotado" };

  // Vitalício e cortesia permanente não olham prazo.
  if (a.semExpiracao) return { vale: true };

  // Sem prazo calculado não há acesso: "para sempre" precisa ser dito em `semExpiracao`.
  if (!a.cicloFimEm) return { vale: false, motivo: "prazo-esgotado" };

  return a.cicloFimEm.getTime() >= agora.getTime()
    ? { vale: true }
    : { vale: false, motivo: "prazo-esgotado" };
}

/* ============================================================
   ACESSO EFETIVO
   ============================================================ */

/** O que o aluno pode acessar de um curso. */
export type AcessoCurso =
  | { tipo: "completo"; porPlanos: string[] }
  | { tipo: "parcial"; moduleIds: Set<string>; porPlanos: string[] }
  | { tipo: "nenhum" };

export type AcessoEfetivo = {
  /** Acesso irrestrito (ADMIN/INSTRUTOR). */
  irrestrito: boolean;
  /** A conta está suspensa: nada é liberado. */
  contaSuspensa: boolean;
  /** courseId → o que ele alcança nesse curso. */
  porCurso: Map<string, AcessoCurso>;
  modulosExtras: Set<string>;
};

/**
 * Calcula o acesso efetivo somando todas as assinaturas válidas.
 *
 * É aqui que "união, nunca interseção" acontece: percorremos todas as
 * assinaturas que valem e vamos ACRESCENTANDO. Nenhum ramo deste
 * algoritmo remove um acesso já concedido — é o que garante que um plano
 * restritivo não anule outro mais generoso.
 */
export function calcularAcesso(
  aluno: AlunoParaAcesso,
  agora: Date = new Date(),
): AcessoEfetivo {
  const porCurso = new Map<string, AcessoCurso>();
  const modulosExtras = new Set(aluno.modulosExtras);

  // Quem revisa o conteúdo precisa ver o conteúdo, inclusive o não
  // publicado. Vem antes da suspensão porque é papel, não assinatura.
  if (aluno.papel === "ADMIN" || aluno.papel === "INSTRUTOR") {
    return { irrestrito: true, contaSuspensa: false, porCurso, modulosExtras };
  }

  // Suspensão da conta é mais forte que qualquer assinatura: bloqueia
  // inclusive o gratuito. O progresso é preservado; só o acesso para.
  if (aluno.situacao === "SUSPENSO") {
    return { irrestrito: false, contaSuspensa: true, porCurso, modulosExtras };
  }

  for (const assinatura of aluno.assinaturas) {
    if (!assinaturaVale(assinatura, agora).vale) continue;

    for (const curso of assinatura.plano.cursos) {
      const atual = porCurso.get(curso.courseId);

      // Curso completo absorve tudo o que houver: uma vez completo, os
      // módulos de outro plano já estão contidos.
      if (curso.abrangencia === "CURSO_COMPLETO") {
        if (atual?.tipo === "completo") {
          atual.porPlanos.push(assinatura.plano.nome);
        } else {
          porCurso.set(curso.courseId, {
            tipo: "completo",
            porPlanos: [...(atual?.tipo === "parcial" ? atual.porPlanos : []), assinatura.plano.nome],
          });
        }
        continue;
      }

      // Módulos específicos: some ao que já existe, sem nunca rebaixar um
      // acesso completo que outro plano concedeu.
      if (atual?.tipo === "completo") {
        atual.porPlanos.push(assinatura.plano.nome);
        continue;
      }

      const modulos = new Set(atual?.tipo === "parcial" ? atual.moduleIds : []);
      for (const id of curso.moduleIds) modulos.add(id);

      porCurso.set(curso.courseId, {
        tipo: "parcial",
        moduleIds: modulos,
        porPlanos: [...(atual?.tipo === "parcial" ? atual.porPlanos : []), assinatura.plano.nome],
      });
    }
  }

  return { irrestrito: false, contaSuspensa: false, porCurso, modulosExtras };
}

/* ============================================================
   PERGUNTAS PONTUAIS
   ============================================================ */

export type MotivoBloqueio =
  | "conta-suspensa"
  | "sem-plano"
  | "modulo-fora-do-plano";

export type Veredito =
  | { permitido: true }
  | { permitido: false; motivo: MotivoBloqueio; mensagem: string };

/** Mensagens dos motivos que este motor emite. */
const MENSAGEM = {
  "conta-suspensa":
    "Seu acesso está suspenso. Seu progresso está guardado: fale com o suporte.",
  "sem-plano":
    "Você ainda não tem acesso a este conteúdo. Seu progresso continua salvo.",
  "modulo-fora-do-plano":
    "Este módulo não está incluído no seu plano atual. Os demais módulos continuam liberados.",
} as const satisfies Partial<Record<MotivoBloqueio, string>>;

/** Pode entrar neste curso (em qualquer parte dele)? */
export function podeVerCurso(acesso: AcessoEfetivo, courseId: string): Veredito {
  if (acesso.irrestrito) return { permitido: true };
  if (acesso.contaSuspensa) {
    return { permitido: false, motivo: "conta-suspensa", mensagem: MENSAGEM["conta-suspensa"] };
  }

  const doCurso = acesso.porCurso.get(courseId);
  // "parcial" com conjunto vazio não é acesso: é um plano que lista o
  // curso e nenhum módulo. Tratar como liberado abriria o curso inteiro.
  if (!doCurso || doCurso.tipo === "nenhum") {
    return { permitido: false, motivo: "sem-plano", mensagem: MENSAGEM["sem-plano"] };
  }
  if (doCurso.tipo === "parcial" && doCurso.moduleIds.size === 0) {
    return { permitido: false, motivo: "sem-plano", mensagem: MENSAGEM["sem-plano"] };
  }

  return { permitido: true };
}

/** Pode abrir este módulo especificamente? */
export function podeVerModulo(
  acesso: AcessoEfetivo,
  courseId: string,
  moduleId: string,
  /** Módulo pago à parte: o curso completo não basta. */
  extra = false,
): Veredito {
  if (acesso.irrestrito) return { permitido: true };
  if (acesso.contaSuspensa) {
    return { permitido: false, motivo: "conta-suspensa", mensagem: MENSAGEM["conta-suspensa"] };
  }

  const doCurso = acesso.porCurso.get(courseId);
  if (!doCurso || doCurso.tipo === "nenhum") {
    return { permitido: false, motivo: "sem-plano", mensagem: MENSAGEM["sem-plano"] };
  }
  if (extra && acesso.modulosExtras.has(moduleId)) return { permitido: true };
  if (doCurso.tipo === "completo" && !extra) return { permitido: true };

  return doCurso.tipo === "parcial" && doCurso.moduleIds.has(moduleId)
    ? { permitido: true }
    : {
        permitido: false,
        motivo: "modulo-fora-do-plano",
        mensagem: MENSAGEM["modulo-fora-do-plano"],
      };
}

/** Os cursos que o aluno alcança, para filtrar listagens. */
export function cursosAlcancados(acesso: AcessoEfetivo): string[] {
  if (acesso.contaSuspensa) return [];
  return [...acesso.porCurso.keys()].filter(
    (id) => podeVerCurso(acesso, id).permitido,
  );
}
