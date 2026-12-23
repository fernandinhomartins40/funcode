import { PrismaClient } from "@prisma/client";

const global_ = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = global_.prisma ?? new PrismaClient({ log: ["error"] });

if (process.env.NODE_ENV !== "production") global_.prisma = prisma;

export * from "@prisma/client";
