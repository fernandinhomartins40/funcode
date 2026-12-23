/** Textos curtos calculados: plural, iniciais e datas em relação a hoje, no fuso de Brasília. */

export const plural = (n: number, um: string, muitos: string) => `${n} ${n === 1 ? um : muitos}`;

export const iniciais = (nome: string) => {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? (partes.at(-1)?.[0] ?? "") : "")).toUpperCase();
};

const diaEmBrasilia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });
const meiaNoite = (d: Date) => Date.parse(`${diaEmBrasilia.format(d)}T00:00:00Z`);

/** Início do dia de hoje, no formato em que as datas de encontro são gravadas (meia-noite UTC). */
export const hoje = () => new Date(meiaNoite(new Date()));

/** Dias de hoje até a data de um encontro (gravada à meia-noite UTC). */
export const diasAteEncontro = (data: Date) => Math.round((data.getTime() - hoje().getTime()) / 86_400_000);

export function contagem(data: Date): string {
  const n = diasAteEncontro(data);
  if (n === 0) return "É hoje";
  if (n === 1) return "É amanhã";
  return n > 0 ? `Faltam ${n} dias` : `Foi há ${plural(-n, "dia", "dias")}`;
}

/** Quanto tempo faz, para um instante (entrada, registro, aviso). */
export function faz(instante: Date | null): string {
  if (!instante) return "Nunca";
  const n = Math.round((meiaNoite(new Date()) - meiaNoite(instante)) / 86_400_000);
  if (n <= 0) return "Hoje";
  if (n === 1) return "Ontem";
  if (n < 30) return `Há ${n} dias`;
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" }).format(instante);
}

export const horaCheia = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export const SITUACAO_TURMA = {
  RASCUNHO: "Rascunho",
  INSCRICOES_ABERTAS: "Inscrições abertas",
  EM_ANDAMENTO: "Em andamento",
  CONCLUIDA: "Concluída",
  CANCELADA: "Cancelada",
} as const;

export const MODALIDADE = { ONLINE: "Online", PRESENCIAL: "Presencial", HIBRIDA: "Híbrida" } as const;
export const PAPEL = { ALUNO: "Aluno", INSTRUTOR: "Instrutor", ADMIN: "Admin" } as const;
export const PRESENCA = { PRESENTE: "Presente", FALTA: "Falta", JUSTIFICADA: "Falta justificada" } as const;

export const ACAO: Record<string, string> = {
  "conta.criada": "Conta criada",
  "conta.senha.redefinida": "Senha provisória gerada",
  "conta.papel.alterado": "Papel alterado",
  "conta.situacao.alterada": "Situação alterada",
  "acesso.liberado": "Acesso liberado",
  "acesso.encerrado": "Acesso encerrado",
  "aviso.enviado": "Aviso enviado",
  "turma.criada": "Turma criada",
  "turma.alterada": "Turma alterada",
  "turma.aluno.adicionado": "Aluno entrou na turma",
  "turma.aluno.removido": "Aluno saiu da turma",
  "turma.fila.chamado": "Chamado da lista de espera",
  "turma.fila.removido": "Tirado da lista de espera",
  "curso.publicado": "Curso publicado",
  "curso.despublicado": "Curso voltou para rascunho",
};

/** O nome de ações que não estão na lista (ex.: vindas da API de fora) aparece como foi gravado. */
export const nomeDaAcao = (acao: string) => ACAO[acao] ?? acao;
