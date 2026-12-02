---
allowed-tools: Bash(docker *)
---
Reset the database to a clean state.

This destroys all data and recreates the database from the schema and seeds.

1. Warn the user that ALL data will be deleted. Ask for confirmation.
2. Run: `docker compose down -v` to remove the database volume
3. Run: `docker compose up dev` to restart with a fresh database

The dev container automatically runs migrations and seeds on startup, so the database will be recreated with the schema from `prisma/schema.prisma` and seed data from `prisma/seed.ts`.
