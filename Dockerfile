# Battle-tested Dockerfile for Next.js + Prisma on ECS Fargate (ARM64).
# Alpine base. Prisma supports musl engines as long as schema.prisma declares
# `linux-musl-openssl-3.0.x` in binaryTargets — do NOT install libc6-compat or
# any glibc shim, that breaks the musl engine. Avoid npx in container CMDs
# (permission issues): call node binaries directly.
#
# Pinned by SHA256 to lock the supply chain. Bump together with the digest
# in dev.Dockerfile — the two must stay in sync or dev and prod drift.
#
# ⚠️ A DIGEST PIN ROTS, AND NOTHING IN THE BUILD WILL TELL YOU. This pin moved
# from node 22.23.1 to 22.23.2 on 2026-08-24 because
# `snyk container test --file=Dockerfile` found the 22.23.1 runtime carrying 10
# advisories — 1 critical (CVE-2026-58043, directory traversal), 5 high,
# 4 medium — all fixed in 22.23.2. The pin was only weeks old and every
# dependency signal (`npm audit`, `snyk test`) said the app was clean, because
# the finding was in the base image, not the dependency tree.
#
# So: re-scan the pinned base on every deploy, and treat a RECENT pin as no
# safer than an old one.
#   snyk container test <image> --file=Dockerfile --severity-threshold=low
#
# Keep the Alpine minor when bumping — apk packages resolve against that
# release, so moving it changes more than Node.

# ── Stage 1: Install dependencies ──
FROM node:22.23.5-alpine3.23@sha256:6868d4695b947ee120bffaa463fecd68cde370d7bfec92955e7c8ac576b4f475 AS deps

RUN apk add --no-cache openssl ca-certificates

WORKDIR /app
COPY package.json package-lock.json* ./
COPY prisma ./prisma/
# --ignore-scripts skips our postinstall (`prisma generate`), which would
# otherwise fail here: Prisma 7's config loader needs prisma.config.ts (not
# yet copied) and DATABASE_URL. The builder stage runs `prisma generate`
# explicitly once everything is in place.
RUN npm ci --ignore-scripts --loglevel=error

# ── Stage 2: Build the application ──
FROM node:22.23.5-alpine3.23@sha256:6868d4695b947ee120bffaa463fecd68cde370d7bfec92955e7c8ac576b4f475 AS builder

RUN apk add --no-cache openssl ca-certificates

WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Prisma 7's config loader resolves env() at config-load time even for
# `generate` (which never opens a DB connection). Provide a dummy URL so
# the build step doesn't fail; the real DATABASE_URL is set at runtime via
# the docker-compose env_file / ECS task definition.
#
# Same pattern applies to ANY env var your code reads at module load
# (a top-level `process.env.X` that throws when unset, or an SDK client constructed
# at import time): `next build` evaluates every route module to collect page
# data, so a missing var fails the build. Add a placeholder ENV here for each
# one; real values inject at runtime.
ENV DATABASE_URL=postgresql://placeholder:placeholder@localhost:5432/placeholder

# Generate Prisma client into src/generated/prisma (path comes from
# schema.prisma's generator output field).
RUN node node_modules/prisma/build/index.js generate

# Also compiles prisma/seed.ts to prisma/seed.mjs (the `build:seed` script) so
# the seed runs in production without devDependencies. ESM because the v7
# generated client uses import.meta.url, which only works under ESM.
RUN npm run build

# Drop devDependencies from node_modules so the runner stage stays slim.
RUN npm prune --omit=dev

# ── Stage 3: Production image ──
FROM node:22.23.5-alpine3.23@sha256:6868d4695b947ee120bffaa463fecd68cde370d7bfec92955e7c8ac576b4f475 AS runner

RUN apk add --no-cache openssl ca-certificates

# Strip the global npm CLI (and corepack) from the runtime image. The CMD
# calls node / the prisma build directly, so npm is dead weight — and its
# own dependency tree is where most container-scan (Snyk) findings come
# from. Build stages keep npm.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

WORKDIR /app

ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000

# Run as non-root (BusyBox flags — Alpine doesn't support --system/--uid)
RUN addgroup -S -g 1001 nodejs && \
    adduser -S -u 1001 -G nodejs nextjs
USER nextjs

# Copy standalone output (includes only what's needed to run)
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# Overlay the pruned (prod-only) node_modules from the builder. This is a
# superset of what Next's standalone tracer copied, and crucially it
# includes the prisma CLI + its loader deps (jiti, c12, dotenv) used by
# `prisma migrate deploy` at startup.
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules

# Copy Prisma schema, committed migrations, generated seed, and the v7
# prisma.config.ts. `migrate deploy` at startup needs all of them; the
# prisma/migrations directory is the only thing it actually applies.
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/prisma.config.ts ./prisma.config.ts

# ⚠️ Files read at RUNTIME are not traced by Next's standalone build. If the
# app reads files with `fs` / `process.cwd()` (e.g. a `data/` folder of CSVs,
# a templates/ dir), COPY that directory here explicitly — otherwise the
# build and boot both pass and the page only 500s when a user loads it:
# COPY --from=builder --chown=nextjs:nodejs /app/data ./data

EXPOSE 3000

# Run migrations, seed, then start the app.
# `migrate deploy` applies the committed SQL in prisma/migrations and nothing
# else: it never infers a change from schema.prisma and never drops a column,
# which is why production uses it instead of `db push`. Applying an
# already-applied migration is a no-op, so a redeploy is safe.
#
# ⚠️ This means a schema edit is NOT picked up on its own. Turn it into a
# migration first — `npm run migrate` — and commit the generated SQL. See
# "Adding a database model" in .claude/CLAUDE.md.
#
# Keep the migrate + seed steps in step with `stoda:boot` in package.json.
CMD node node_modules/prisma/build/index.js migrate deploy && \
    node prisma/seed.mjs && \
    node server.js
