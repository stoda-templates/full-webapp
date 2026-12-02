import { PrismaClient } from '@/generated/prisma/client';
import { makePgAdapter } from './pg-adapter';

// Single shared Prisma client instance.
// In development, Next.js hot-reloads modules — this prevents
// creating a new database connection on every reload.
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma || new PrismaClient({ adapter: makePgAdapter(databaseUrl) });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
