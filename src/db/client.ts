import dotenv from "dotenv";
dotenv.config({ override: true });

// Ensure fallback database path is set even if .env is missing or deleted
if (!process.env.SQLITE_URL) {
  process.env.SQLITE_URL = "file:./dev.db";
}

import { PrismaClient } from "@prisma/client";

// Prevent multiple instances of Prisma Client in development
const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === "production" ? ["error"] : ["query", "info", "warn", "error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
