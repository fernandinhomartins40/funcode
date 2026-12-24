import { PrismaClient } from "@prisma/client";
import { conferirFiltros } from "./seguro";

const global_ = globalThis as unknown as { prisma?: PrismaClient };

/** O único cliente do portal. Filtro com `undefined` é recusado (ver seguro.ts). */
export const criarPrisma = (opcoes: ConstructorParameters<typeof PrismaClient>[0]) =>
  new PrismaClient(opcoes).$extends({
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          conferirFiltros(model, operation, args);
          return query(args);
        },
      },
    },
  }) as unknown as PrismaClient;

export const prisma = global_.prisma ?? criarPrisma({ log: ["error"] });

if (process.env.NODE_ENV !== "production") global_.prisma = prisma;

export * from "@prisma/client";
