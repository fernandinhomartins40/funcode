// Qual IA conversa na esfera. A escolha é do aluno e fica guardada (config/voz.json, iaConversa): conta sem login ou sem
// limite não vira outra conta, vira uma explicação. Só vale uma IA que saiba conversar com as ferramentas fechadas.
import type { PerfilResumo, Provedor } from "../tipos.js";
import { IAS_DAS_BOAS_VINDAS, nomesDasIas, OFERTA } from "../ofertas.js";
import { semLoginNaConta } from "../pergunta.js";

/** Com o que a tela de Contas já tem: sem conta, o botão Conta de cada IA; com conta, o Entrar dela. */
export const comoEntrar = (temConta: boolean) =>
  `Para conversar, entre na sua conta do ${nomesDasIas()}. Abra Ajustes, depois Contas, ${temConta ? "toque na conta e escolha Entrar nesta conta" : `e toque em Conta, ao lado de ${IAS_DAS_BOAS_VINDAS.map((p) => (p === "codex" ? "Codex" : OFERTA[p].nome)).join(" ou de ")}`}. Sem login eu já abro um projeto, digo o status e paro uma IA.`;
export const CONTA_SAIU = "A conta que eu usava para conversar saiu do Codey. Escolha outra em Ajustes, Voz.";

export type Quem = { conta: PerfilResumo } | { aviso: string } | { escolher: PerfilResumo[] };

export function quemConversa(perfis: PerfilResumo[], escolhida: string | undefined, sabeConversar: (p: Provedor) => boolean): Quem {
  const servem = perfis.filter((p) => sabeConversar(p.provedor));
  if (escolhida) {
    const conta = servem.find((p) => p.id === escolhida);
    if (!conta) return { aviso: CONTA_SAIU };
    return conta.logado === false ? { aviso: semLoginNaConta(conta) } : { conta };
  }
  const prontas = servem.filter((p) => p.logado !== false);
  if (!prontas.length) return { aviso: comoEntrar(servem.length > 0) };
  return prontas.length === 1 ? { conta: prontas[0] } : { escolher: prontas };
}
