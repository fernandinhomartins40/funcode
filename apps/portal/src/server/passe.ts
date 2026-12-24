// Passe do Codey: diz, com a assinatura do portal, que a conta tinha acesso há menos de 14 dias. Vale para um aparelho só.
// O Codey confere sem internet com a chave pública que vem dentro dele.
import { createHash, createPrivateKey, sign, type KeyObject } from "node:crypto";
import { cursosAlcancados } from "@/lib/motor-acesso";
import { acessoDoAluno } from "./acesso";

export const DURACAO_DO_PASSE_MS = 14 * 24 * 60 * 60_000;

/** Ed25519 em PKCS8/DER, base64 em uma linha. Vazia ou inválida: o portal segue igual e só não emite passe. */
export function chaveDoPasse(texto = process.env.PASSE_CHAVE_PRIVADA): KeyObject | null {
  if (!texto) return null;
  try {
    const chave = createPrivateKey({ key: Buffer.from(texto, "base64"), format: "der", type: "pkcs8" });
    return chave.asymmetricKeyType === "ed25519" ? chave : null;
  } catch {
    return null; // sem detalhe no log: a mensagem do Node poderia citar o valor
  }
}

/** `corpo.assinatura`, os dois em base64url. O aparelho entra pelo resumo da chave dele. */
export function assinarPasse(chave: KeyObject, chaveDoAparelho: string, agora: number): string {
  const aparelho = createHash("sha256").update(chaveDoAparelho).digest("hex");
  const corpo = Buffer.from(JSON.stringify({ versao: 1, aparelho, emitidoEm: agora, validoAte: agora + DURACAO_DO_PASSE_MS })).toString("base64url");
  return `${corpo}.${sign(null, Buffer.from(corpo), chave).toString("base64url")}`;
}

/** Acesso ativo: conta sem suspensão e com pelo menos um curso aberto hoje. */
export async function temAcessoAtivo(userId: string): Promise<boolean> {
  const a = await acessoDoAluno(userId);
  return a.irrestrito || cursosAlcancados(a).length > 0;
}
