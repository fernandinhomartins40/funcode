// Filtro com `undefined` no Prisma é filtro nenhum. O cliente do portal recusa, seja qual for a rota.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { criarPrisma } from "@funcode/db";

// Sem banco: a recusa vem antes de qualquer conexão, e o que passa falha por não achar o servidor.
const p = criarPrisma({ datasourceUrl: "postgresql://x:x@127.0.0.1:1/x?connect_timeout=1", log: [] });
const nada = undefined;

describe("filtro sem valor", () => {
  test("é recusado em toda operação, em qualquer profundidade e dentro de transação", async () => {
    const ruins: (() => Promise<unknown>)[] = [
      () => p.session.findFirst({ where: { id: nada, userId: "a" } }),
      () => p.user.findMany({ where: nada }),
      () => p.user.findFirst({ where: { OR: [{ email: nada }, { nome: "x" }] } }),
      () => p.user.count({ where: { email: { contains: nada } } }),
      () => p.dispositivo.updateMany({ where: { userId: nada }, data: { nomePc: "x" } }),
      () => p.pushSubscription.deleteMany({ where: { userId: nada } }),
      () => p.pushSubscription.upsert({ where: { endpoint: nada as never }, create: {} as never, update: {} }),
      () => p.user.findMany({ include: { sessoes: { where: { id: nada } } } as never }),
      () => p.user.update({ where: { id: "a" }, data: { pushSubscriptions: { deleteMany: { id: nada } } } as never }),
      () => p.user.findMany({ cursor: { id: nada } as never }),
      () => p.$transaction([p.session.deleteMany({ where: { userId: nada } })]),
    ];
    for (const r of ruins) await expect(r().then(() => "passou"), String(r)).rejects.toThrow(/Filtro sem valor/);
  });

  test("filtro com valor, nulo, data e campo opcional sem valor seguem para o banco", async () => {
    const bons: (() => Promise<unknown>)[] = [
      () => p.dispositivo.findMany({ where: { userId: "a", revogadoEm: null, criadoEm: { gt: new Date() } }, take: nada, orderBy: nada }),
      () => p.user.update({ where: { id: "a" }, data: { nome: nada } }),
    ];
    for (const r of bons) await expect(r()).rejects.toThrow(/Can't reach database/);
  });

  test("o portal só tem um cliente do banco", () => {
    const raiz = fileURLToPath(new URL("../src/", import.meta.url));
    const arquivos = readdirSync(raiz, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f));
    const ruins = arquivos.filter((f) => /new PrismaClient|from "@prisma\/client"/.test(readFileSync(path.join(raiz, f), "utf8")));
    expect(ruins).toEqual([]);
  });
});
