import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@funcode/db";
import { lerCpf } from "@/lib/cpf";
import type { Buscar } from "./asaas";

// Asaas de mentira, no formato da documentação pública (API v3). Substitui o `fetch`: nada sai para a rede.
// As cobranças ficam em `cobrancas_simuladas`, para sobreviver a reinício e para os testes mexerem nelas.
// O CPF chega aqui como chegaria lá, é conferido e descartado.

const json = (corpo: unknown, status = 200) => Response.json(corpo, { status });
const recusa = (code: string, description: string) => json({ errors: [{ code, description }] }, 400);
const novoId = (tipo: string) => `${tipo}_teste${randomBytes(9).toString("hex")}`;

/** Não é um Pix: nenhum banco aceita este texto. */
export const pixDeMentira = (cobranca: string) => `FUNCODE-TESTE.NAO-E-UM-PIX.NADA-E-COBRADO.${cobranca}`;

export function asaasFalso(banco: PrismaClient): Buscar {
  return async (url, init) => {
    const rota = new URL(url).pathname.replace(/^\/v3/, "");
    const metodo = init.method ?? "GET";
    const corpo = (init.body ? JSON.parse(String(init.body)) : {}) as Record<string, unknown>;

    if (metodo === "POST" && rota === "/customers") {
      if (!corpo.name) return recusa("invalid_name", "O nome deve ser informado.");
      if (!lerCpf(String(corpo.cpfCnpj ?? ""))) return recusa("invalid_cpfCnpj", "O CPF/CNPJ informado é inválido.");
      return json({ object: "customer", id: novoId("cus"), dateCreated: new Date().toISOString().slice(0, 10), name: corpo.name, deleted: false });
    }
    if (metodo === "POST" && rota === "/payments") {
      if (typeof corpo.value !== "number" || corpo.value < 5) return recusa("invalid_value", "O valor da cobrança é menor que o mínimo.");
      const id = novoId("pay");
      const dados = {
        object: "payment",
        id,
        dateCreated: new Date().toISOString().slice(0, 10),
        customer: corpo.customer,
        value: corpo.value,
        netValue: corpo.value,
        billingType: corpo.billingType,
        status: "PENDING",
        dueDate: corpo.dueDate,
        description: corpo.description,
        externalReference: corpo.externalReference,
        invoiceUrl: `/app/inscricao/cartao-de-teste/${id}`,
        deleted: false,
      };
      await banco.cobrancaSimulada.create({ data: { id, dados: dados as never } });
      return json(dados);
    }

    const [, id, parte] = /^\/payments\/([\w-]+)(\/pixQrCode)?$/.exec(rota) ?? [];
    const linha = id ? await banco.cobrancaSimulada.findUnique({ where: { id } }) : null;
    if (!linha) return json({ errors: [{ code: "not_found", description: "Não encontrado." }] }, 404);
    const dados = linha.dados as Record<string, unknown>;
    if (parte) {
      const { toDataURL } = await import("qrcode");
      const payload = pixDeMentira(id!);
      return json({ encodedImage: (await toDataURL(payload, { margin: 2, width: 480 })).split(",")[1], payload, expirationDate: `${dados.dueDate} 23:59:59` });
    }
    if (metodo === "GET") return json(dados);
    if (metodo === "DELETE") {
      if (dados.status !== "PENDING" && dados.status !== "OVERDUE") return recusa("invalid_action", "Esta cobrança não pode ser removida.");
      await mudarNoFalso(banco, id!, { deleted: true });
      return json({ deleted: true, id });
    }
    return json({}, 405);
  };
}

/** Muda a cobrança do lado do "Asaas", como se o pagamento acontecesse lá. */
export async function mudarNoFalso(banco: PrismaClient, id: string, mudanca: Record<string, unknown>) {
  const { dados } = await banco.cobrancaSimulada.findUniqueOrThrow({ where: { id } });
  await banco.cobrancaSimulada.update({ where: { id }, data: { dados: { ...(dados as object), ...mudanca } as never } });
}
