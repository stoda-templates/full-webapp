import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

// Prisma v7 moved datasource URLs and migration/seed config out of
// schema.prisma. The Prisma CLI reads this file at the project root.
//
// `dotenv/config` is needed because the CLI resolves env() at config-load
// time, including for commands like `generate` that don't open a DB
// connection. In containers env_file already populates these vars, but
// dotenv is a no-op when they're already set.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    // Local-dev seed command (tsx is a devDependency). Deployed images (the
    // Dockerfile CMD, and `stoda:boot` on Stoda) seed with the compiled
    // prisma/seed.mjs instead.
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
