// Chaves de configuração lidas a cada pedido. Fora daqui, nada decide se o cadastro ou o e-mail estão ligados.

/** Cadastro pela própria pessoa. Fechado até alguém escrever exatamente "sim". O admin cria contas sempre. */
export const cadastroAberto = (): boolean => process.env.CADASTRO_ABERTO === "sim";

/** A mesma condição de `enviarEmail`: sem isto nada sai, e a tela não pode prometer e-mail. */
export const emailLigado = (): boolean => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

/**
 * Endereço da ponte (servidor que liga o Codey do aluno ao portal). Vazio ou inválido: a função some das telas
 * e o servidor recusa. Sem criptografia, só no próprio PC.
 */
export function enderecoDaPonte(): string | null {
  try {
    const u = new URL(process.env.PONTE_URL ?? "");
    const segura = u.protocol === "wss:" || (u.protocol === "ws:" && u.hostname === "127.0.0.1");
    return segura ? u.origin : null;
  } catch {
    return null;
  }
}

export type ModoPagamento = "desligado" | "simulado" | "asaas";
/** Quem escreve isto sabe que vai cobrar dinheiro de verdade. */
export const FRASE_DE_LIBERACAO = "sim-cobrar-de-verdade";
const URL_ASAAS = { $aact_prod_: "https://api.asaas.com/v3", $aact_hmlg_: "https://api-sandbox.asaas.com/v3" };

/** O endereço do Asaas sai do começo da chave: não dá para misturar a chave de um ambiente com o endereço do outro. */
export const urlDoAsaas = (chave = ""): string | null => Object.entries(URL_ASAAS).find(([p]) => chave.startsWith(p) && chave.length > p.length + 20)?.[1] ?? null;

function enderecoDeTeste(env: NodeJS.ProcessEnv): boolean {
  try {
    const host = new URL(env.PUBLIC_APP_URL ?? "").hostname.replace(/\.$/, "");
    return host !== "" && host !== "funcode.com.br" && !host.endsWith(".funcode.com.br");
  } catch {
    return false;
  }
}

/**
 * Como a compra funciona agora. Na dúvida, desligada: a tela some e o servidor recusa.
 * `impedimento` diz por que um modo pedido não foi aceito (vai para o log ao iniciar e para a tela do admin).
 */
export function pagamento(env: NodeJS.ProcessEnv = process.env): { modo: ModoPagamento; impedimento?: string } {
  const pedido = env.PAGAMENTO || "desligado";
  const recusa = (impedimento: string) => ({ modo: "desligado" as const, impedimento });
  if (pedido === "desligado") return { modo: "desligado" };
  if (pedido === "simulado") {
    return enderecoDeTeste(env) ? { modo: "simulado" } : recusa("O modo simulado não funciona no endereço de produção: qualquer pessoa ganharia acesso sem pagar.");
  }
  if (pedido !== "asaas") return recusa("PAGAMENTO aceita desligado, simulado ou asaas.");
  if (!urlDoAsaas(env.ASAAS_API_KEY)) return recusa("Falta uma chave válida em ASAAS_API_KEY.");
  if (env.PAGAMENTO_LIBERADO !== FRASE_DE_LIBERACAO) return recusa("Falta a liberação explícita em PAGAMENTO_LIBERADO.");
  if ((env.ASAAS_WEBHOOK_TOKEN ?? "").length < 32) return recusa("ASAAS_WEBHOOK_TOKEN precisa de ao menos 32 caracteres.");
  return { modo: "asaas" };
}

export const compraLigada = (): boolean => pagamento().modo !== "desligado";
