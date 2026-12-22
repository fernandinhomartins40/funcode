// Quais IAs o Codey oferece. É o único lugar: desligar `oferecida` tira a IA das boas-vindas, de conta nova e dos textos.
// Contas e projetos que já existem continuam funcionando (decisão D3 do PLANO: o Claude pode sair se a Anthropic não autorizar).
// Vale no servidor e no painel: nada de node aqui.
import { PROVEDORES, type Provedor } from "./motores/contrato.js";

interface Oferta {
  oferecida: boolean;
  nome: string; // como o aluno conhece a conta
  boasVindas: boolean; // aparece no primeiro uso: vem com o Codey e faz o login na própria tela
  assinatura: string; // o que o aluno precisa ter
}

export const OFERTA: Record<Provedor, Oferta> = {
  claude: { oferecida: true, nome: "Claude", boasVindas: true, assinatura: "Assinatura paga do Claude (Pro ou Max), da Anthropic." },
  codex: { oferecida: true, nome: "ChatGPT", boasVindas: true, assinatura: "Conta do ChatGPT, da OpenAI. O plano pago rende mais." },
  // O Antigravity não vem com o Codey e pede um código num terminal: fica só em Ajustes.
  antigravity: { oferecida: true, nome: "Google", boasVindas: false, assinatura: "Conta Google com o Antigravity instalado." },
};

export const IAS_OFERECIDAS = PROVEDORES.filter((p) => OFERTA[p].oferecida);
export const IAS_DAS_BOAS_VINDAS = IAS_OFERECIDAS.filter((p) => OFERTA[p].boasVindas);
/** "Claude ou do ChatGPT". */
export const nomesDasIas = (lista: Provedor[] = IAS_DAS_BOAS_VINDAS) => lista.map((p) => OFERTA[p].nome).join(" ou do ");
