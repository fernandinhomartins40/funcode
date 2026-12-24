// Passe: prova, assinada pelo portal, de que esta conta tinha acesso há menos de 14 dias. Confere sem internet.
// Hoje ele só informa. Sem passe o Codey continua funcionando e o projeto do aluno abre do mesmo jeito.
import { createHash, createPublicKey, verify } from "node:crypto";
import { z } from "zod";
import type { Cofre } from "./cofre.js";

/** Par da PASSE_CHAVE_PRIVADA do portal (docs/PORTAL.md). Pública: pode ficar no repositório. */
export const CHAVE_PUBLICA = "MCowBQYDK2VwAyEALq/P9sRaFADtoMRHuI6zagpOTCwtFZWhsV5t58Z9U4I=";
export const DURACAO_MS = 14 * 24 * 60 * 60_000;

const corpoDoPasse = z.strictObject({
  versao: z.literal(1),
  aparelho: z.string().regex(/^[0-9a-f]{64}$/),
  emitidoEm: z.number().int().positive(),
  validoAte: z.number().int().positive(),
});
export type Passe = z.infer<typeof corpoDoPasse>;

/** Devolve o conteúdo se a assinatura é do portal e o passe é deste aparelho. Não olha o relógio. */
export function lerPasse(bruto: unknown, chaveDoAparelho: string, publica = CHAVE_PUBLICA): Passe | undefined {
  if (typeof bruto !== "string" || bruto.length > 1000) return undefined;
  const [corpo, assinatura, ...sobra] = bruto.split(".");
  if (!corpo || !assinatura || sobra.length) return undefined;
  try {
    const chave = createPublicKey({ key: Buffer.from(publica, "base64"), format: "der", type: "spki" });
    if (chave.asymmetricKeyType !== "ed25519" || !verify(null, Buffer.from(corpo), chave, Buffer.from(assinatura, "base64url"))) return undefined;
    const p = corpoDoPasse.parse(JSON.parse(Buffer.from(corpo, "base64url").toString("utf8")));
    if (p.aparelho !== createHash("sha256").update(chaveDoAparelho).digest("hex")) return undefined;
    return p.validoAte > p.emitidoEm && p.validoAte - p.emitidoEm <= DURACAO_MS ? p : undefined;
  } catch {
    return undefined;
  }
}

const guardado = z.object({ passe: z.string(), visto: z.number() });

export interface DepsPasse {
  cofre: Cofre;
  chave: () => string | undefined;
  publica?: string;
  agora?: () => number;
  /** Relógio que só anda para a frente enquanto o app está aberto. */
  corrido?: () => number;
}

/**
 * Guarda o passe e o maior horário já visto. Atrasar o relógio do Windows não estica o prazo: vale sempre o maior entre
 * o relógio e o que já passou. Relógio adiantado por engano se corrige na renovação, com a hora do portal.
 */
export function criarPasse(d: DepsPasse) {
  const agora = d.agora ?? Date.now;
  const corrido = d.corrido ?? (() => performance.now());
  let visto = 0;
  let marca = corrido();
  let bruto: string | undefined;
  let gravadoEm = 0;

  const guardar = () => {
    if (!bruto) return;
    d.cofre.gravar("passe", JSON.stringify({ passe: bruto, visto }));
    gravadoEm = visto;
  };
  const hora = (): number => {
    const c = corrido();
    visto = Math.max(agora(), visto + (c - marca));
    marca = c;
    return visto;
  };

  try {
    const g = guardado.parse(JSON.parse(d.cofre.ler("passe") ?? "null"));
    bruto = g.passe;
    visto = gravadoEm = g.visto;
  } catch {
    // sem passe guardado, ou ilegível: o portal manda outro
  }

  const atual = (): Passe | undefined => {
    const chave = d.chave();
    return chave ? lerPasse(bruto, chave, d.publica) : undefined;
  };
  return {
    /** Até quando vale, ou nada. */
    valeAte(): number | undefined {
      const p = atual();
      const h = hora();
      return p && h < p.validoAte ? p.validoAte : undefined;
    },
    /** Pede outro quando falta, está vencido ou já passou um dia. */
    precisaRenovar(): boolean {
      const p = atual();
      return !p || hora() - p.emitidoEm > 24 * 60 * 60_000;
    },
    receber(novo: unknown, agoraNoPortal: unknown): boolean {
      const chave = d.chave();
      const p = chave ? lerPasse(novo, chave, d.publica) : undefined;
      const h = typeof agoraNoPortal === "string" ? Date.parse(agoraNoPortal) : NaN;
      if (!p || !(h >= p.emitidoEm && h < p.validoAte)) return false;
      bruto = novo as string;
      visto = h;
      marca = corrido();
      guardar();
      return true;
    },
    /** De vez em quando, para o maior horário visto sobreviver a fechar o app. */
    anotarHora(): void {
      if (bruto && hora() - gravadoEm > 60 * 60_000) guardar();
    },
    esquecer(): void {
      bruto = undefined;
      d.cofre.apagar("passe");
    },
  };
}
