import { createHash } from "node:crypto";

/** O que a pessoa aceita ao se inscrever. Rascunho: antes de vender, passa por um advogado (AGENTES, seção 6). */
export const TERMO = [
  ["O que está incluído", "O curso Fun Code tem 12 semanas. A inscrição paga libera o curso e a plataforma por 1 ano, contado da confirmação do pagamento."],
  ["Turma e vaga", "Na modalidade com turma, a vaga fica guardada pelo tempo mostrado na tela de pagamento. Se você pagar depois disso e a turma tiver lotado, o seu acesso ao curso é liberado e você entra na frente da lista de espera da turma, com aviso."],
  ["O que não está incluído", "Módulos extras, a assinatura da sua inteligência artificial e o computador são por sua conta."],
  ["Quem pode se inscrever", "Só pessoas com 18 anos ou mais."],
  ["Seus dados", "O Fun Code guarda seu nome, contato, modalidade, cidade, turma, a data deste aceite e a situação do pagamento. O CPF vai direto para a empresa de pagamento e não fica guardado aqui. Dados de cartão nunca passam pelo portal."],
  ["Desistência", "Para desistir, fale com a equipe do Fun Code. Na compra pela internet, a lei garante 7 dias para se arrepender e receber o valor de volta."],
] as const;

/** Muda sozinha quando o texto muda. O texto de cada versão está no histórico do repositório. */
export const VERSAO_DO_TERMO = `2026-12-${createHash("sha256").update(JSON.stringify(TERMO)).digest("hex").slice(0, 10)}`;
