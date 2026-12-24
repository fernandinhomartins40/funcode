import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  user: { findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn(), update: vi.fn() },
  adminAuditLog: { create: vi.fn() },
  $transaction: vi.fn(),
  $queryRaw: vi.fn(),
}));
vi.mock("@funcode/db", () => ({ prisma }));
vi.mock("../src/server/notificacoes", () => ({ notificar: vi.fn() }));

import { tratarFuseAdmin } from "../src/server/fuse-admin";

const CHAVE = "c".repeat(64);
const CONTA = {
  id: "u1",
  nome: "Ana",
  email: "ana@exemplo.com",
  telefone: null,
  papel: "ALUNO",
  situacao: "ATIVO",
  criadoEm: new Date("2026-01-01T00:00:00Z"),
  assinaturas: [{ plan: { nome: "Anual" } }],
  senhaHash: "NAO-PODE-SAIR",
};

function chamar(metodo: string, rota: string, corpo = "", ts = Date.now(), chave = CHAVE) {
  const caminho = `/fuse-admin/v1${rota}`;
  const assinatura = createHmac("sha256", chave)
    .update(`${ts}\n${metodo}\n${caminho}\n${corpo}`)
    .digest("hex");
  return tratarFuseAdmin(
    new Request(`https://x.test/api${caminho}`, {
      method: metodo,
      headers: { "x-fuse-timestamp": String(ts), "x-fuse-signature": assinatura },
      ...(corpo ? { body: corpo } : {}),
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.FUSE_ADMIN_KEY = CHAVE;
  prisma.user.findFirst.mockResolvedValue(CONTA);
});

describe("conector Fuse Admin", () => {
  it("404 sem chave ou com chave curta", async () => {
    delete process.env.FUSE_ADMIN_KEY;
    expect((await chamar("GET", "/health")).status).toBe(404);
    process.env.FUSE_ADMIN_KEY = "curta";
    expect((await chamar("GET", "/health", "", Date.now(), "curta")).status).toBe(404);
  });

  it("aceita assinatura válida e recusa inválida, expirada ou ausente", async () => {
    expect((await chamar("GET", "/health?a=1")).status).toBe(200);
    expect((await chamar("GET", "/health", "", Date.now(), "x".repeat(64))).status).toBe(401);
    expect((await chamar("GET", "/health", "", Date.now() - 301_000)).status).toBe(401);
    const semNada = new Request("https://x.test/api/fuse-admin/v1/health");
    expect((await tratarFuseAdmin(semNada)).status).toBe(401);
  });

  it("lista sem campo sensível e nunca busca aluno gratuito nem admin", async () => {
    prisma.user.findMany.mockResolvedValue([CONTA]);
    prisma.user.count.mockResolvedValue(1);
    const r = await (await chamar("GET", "/users?per_page=9999")).json();
    expect(r.users).toEqual([
      {
        id: "u1",
        name: "Ana",
        email: "ana@exemplo.com",
        phone: null,
        plan: "Anual",
        status: "active",
        created_at: "2026-01-01T00:00:00.000Z",
      },
    ]);
    const busca = prisma.user.findMany.mock.calls[0]![0];
    expect(busca.take).toBe(200);
    expect(busca.where.AND[0].OR.map((o: { papel: string }) => o.papel)).toEqual(["INSTRUTOR", "ALUNO"]);
    expect(busca.where.AND[0].OR[1].assinaturas.some.concedidaManualmente).toBe(false);
  });

  it("a mesma ação assinada não vale duas vezes; assinada de novo, vale; leitura pode repetir", async () => {
    const corpo = JSON.stringify({ actor: "fuse", reason: "teste", action: "block" });
    const agora = Date.now() - 1000;
    expect((await chamar("POST", "/users/u1/actions", corpo, agora)).status).toBe(200);
    for (let i = 0; i < 2; i++) expect((await chamar("POST", "/users/u1/actions", corpo, agora)).status).toBe(401);
    expect(prisma.user.update).toHaveBeenCalledOnce();
    expect((await chamar("POST", "/users/u1/actions", corpo, agora + 1)).status).toBe(200);
    expect(prisma.user.update).toHaveBeenCalledTimes(2);
    for (let i = 0; i < 2; i++) expect((await chamar("GET", "/health", "", agora)).status).toBe(200);
  });

  it("bloqueia com auditoria; recusa sem motivo, ação estranha e conta fora da lista", async () => {
    const corpo = (o: object) => JSON.stringify({ actor: "fuse", reason: "teste", ...o });
    expect((await chamar("POST", "/users/u1/actions", corpo({ action: "block" }))).status).toBe(200);
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { situacao: "SUSPENSO" } });
    expect(prisma.adminAuditLog.create).toHaveBeenCalledOnce();

    expect((await chamar("POST", "/users/u1/actions", corpo({ action: "block", reason: "" }))).status).toBe(400);
    expect((await chamar("POST", "/users/u1/actions", corpo({ action: "approve" }))).status).toBe(400);
    prisma.user.findFirst.mockResolvedValue(null);
    expect((await chamar("POST", "/users/adm/actions", corpo({ action: "block" }))).status).toBe(404);
    expect(prisma.user.update).toHaveBeenCalledOnce();
  });
});
