import { paraCentavos } from "@/lib/dinheiro";

// Conversa com o Asaas (docs.asaas.com, API v3). Só código do servidor chama.
// A chave, o CPF e o corpo das respostas nunca vão para log nem para mensagem de erro.

export class FalhaNoProvedor extends Error {
  constructor(
    /** "dados": o provedor recusou o que foi enviado. "fora": não respondeu como esperado. */
    readonly tipo: "dados" | "fora",
    readonly status = 0,
  ) {
    super(tipo === "dados" ? "O provedor recusou os dados." : "O provedor não respondeu.");
  }
}

export type Buscar = (url: string, init: RequestInit) => Promise<Response>;

/** Uma cobrança como o provedor a vê agora, já conferida no formato. */
export type Cobranca = {
  id: string;
  status: string;
  valorCentavos: number | null;
  /** O Asaas só cobra em real e não manda a moeda. Se um dia mandar outra, a conferência recusa. */
  moeda: string;
  referencia: string | null;
  apagada: boolean;
  link: string | null;
};

const texto = (v: unknown) => (typeof v === "string" && v ? v : null);
const id = (v: unknown) => {
  const t = texto(v);
  if (!t || !/^[\w-]{1,80}$/.test(t)) throw new FalhaNoProvedor("fora");
  return t;
};
const linkSeguro = (v: unknown) => (texto(v) && /^(https:\/\/|\/)/.test(String(v)) ? String(v) : null);

export function criarAsaas({ url, chave, buscar = fetch }: { url: string; chave: string; buscar?: Buscar }) {
  async function pedir(metodo: string, rota: string, corpo?: unknown): Promise<Record<string, unknown>> {
    let r: Response;
    try {
      r = await buscar(url + rota, {
        method: metodo,
        headers: { access_token: chave, "User-Agent": "FunCode", ...(corpo ? { "Content-Type": "application/json" } : {}) },
        body: corpo ? JSON.stringify(corpo) : undefined,
        signal: AbortSignal.timeout(15_000),
        redirect: "error",
      });
    } catch {
      throw new FalhaNoProvedor("fora");
    }
    if (r.status === 400) throw new FalhaNoProvedor("dados", 400);
    if (!r.ok) {
      console.error(`Asaas: ${metodo} ${rota.replace(/\/pay_[\w-]+/, "/pay")} respondeu ${r.status}`);
      throw new FalhaNoProvedor("fora", r.status);
    }
    const dado: unknown = await r.json().catch(() => null);
    if (typeof dado !== "object" || dado === null) throw new FalhaNoProvedor("fora");
    return dado as Record<string, unknown>;
  }

  const cobranca = (d: Record<string, unknown>): Cobranca => ({
    id: id(d.id),
    status: texto(d.status) ?? "",
    valorCentavos: paraCentavos(d.value),
    moeda: d.currency === undefined ? "BRL" : String(d.currency),
    referencia: texto(d.externalReference),
    apagada: d.deleted === true,
    link: linkSeguro(d.invoiceUrl),
  });

  return {
    async cobrar(p: { nome: string; email: string; cpf: string; valorCentavos: number; forma: "PIX" | "CREDIT_CARD"; vence: string; descricao: string; referencia: string }) {
      const cliente = await pedir("POST", "/customers", { name: p.nome, email: p.email, cpfCnpj: p.cpf, notificationDisabled: true });
      const c = cobranca(
        await pedir("POST", "/payments", {
          customer: id(cliente.id),
          billingType: p.forma,
          value: p.valorCentavos / 100,
          dueDate: p.vence,
          description: p.descricao,
          externalReference: p.referencia,
        }),
      );
      if (p.forma === "CREDIT_CARD") return { ...c, pix: null };
      const qr = await pedir("GET", `/payments/${c.id}/pixQrCode`);
      const [codigo, imagem] = [texto(qr.payload), texto(qr.encodedImage)];
      if (!codigo || !imagem || !/^[A-Za-z0-9+/=]+$/.test(imagem)) throw new FalhaNoProvedor("fora");
      return { ...c, pix: { codigo, imagem } };
    },
    consultar: async (cobrancaId: string) => cobranca(await pedir("GET", `/payments/${id(cobrancaId)}`)),
    apagar: async (cobrancaId: string) => void (await pedir("DELETE", `/payments/${id(cobrancaId)}`)),
  };
}
export type Asaas = ReturnType<typeof criarAsaas>;
