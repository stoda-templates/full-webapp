import { PrismaClient } from '../src/generated/prisma/client';
import { makePgAdapter } from '../src/lib/pg-adapter';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');

const prisma = new PrismaClient({ adapter: makePgAdapter(databaseUrl) });

// A unique-constraint violation during seeding is not a failure.
//
// The first deploy legitimately starts TWO tasks against an empty database
// (Terraform brings one up as soon as :latest exists, and the deploy workflow
// immediately rolls it). Both run this seed. Prisma's upsert is a SELECT
// followed by an INSERT rather than one atomic statement, so the loser of that
// race gets P2002 — and "somebody else already created this row" is exactly
// the state we wanted. Wrap every seed write that targets a unique field.
function isAlreadyPresent(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: string }).code === 'P2002'
  );
}

async function main() {
  // Seed your database here.
  // Use upsert so seeds are safe to run multiple times.

  try {
    await prisma.user.upsert({
      where: { email: 'admin@example.com' },
      update: {},
      create: {
        email: 'admin@example.com',
        name: 'Admin',
        role: 'admin',
      },
    });
  } catch (error) {
    if (!isAlreadyPresent(error)) throw error;
    console.log('Seed: admin user already present (concurrent boot).');
  }

  console.log('Seed complete.');
}

main()
  // A genuine seed failure must stop the boot chain. The Dockerfile CMD is
  // `migrate deploy && seed && server.js`, and Stoda fails the container start
  // when `stoda:boot` exits non-zero, so exiting non-zero here keeps the
  // server from coming up half-provisioned.
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
