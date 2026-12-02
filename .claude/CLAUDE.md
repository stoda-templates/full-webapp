# CLAUDE.md

> This file guides Claude when building, modifying, or debugging this project.
> Read it fully before writing any code.

---

## Who is building this

This project is **vibe-coded** — built by a non-developer using an AI coding tool.
Write code that is **simple, explicit, and self-contained**. Avoid clever abstractions
or patterns that require deep engineering knowledge to debug. When in doubt, choose
boring and readable over elegant and clever.

---

## Tech stack

| Layer | Technology |
|---|---|
| **Framework** | Next.js 16 (App Router) |
| **Language** | TypeScript |
| **Database** | PostgreSQL via Prisma ORM (v7, with `@prisma/adapter-pg`) |
| **Styling** | Tailwind CSS v4 |
| **Local dev** | Docker Compose (`docker compose up dev`) |
| **Auth** | Cloudflare Zero Trust headers (`src/proxy.ts`) |

---

## Local development

Local dev runs in Docker Compose. The vibe coder runs `docker compose up dev` and
everything starts — database, migrations, seeds, hot reload.

The `dev` service in `docker-compose.yml` handles:
1. Installing npm packages
2. Generating Prisma client
3. Applying committed migrations (`migrate deploy`, the same command production runs)
4. Running seeds
5. Starting Next.js dev server

**Never ask the user to install Node, npm, or Postgres locally.**
Everything runs inside the containers.

---

## Key patterns

### Adding a new page

Create a file at `src/app/your-page/page.tsx`:
```tsx
export default function YourPage() {
  return <div>Your content here</div>;
}
```

### Adding an API route

Create a file at `src/app/api/your-route/route.ts`:
```ts
import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({ data: 'your data' });
}

export async function POST(request: Request) {
  const body = await request.json();
  return NextResponse.json({ received: body });
}
```

### Adding a database model

1. Add the model to `prisma/schema.prisma`:
```prisma
model Todo {
  id        String   @id @default(cuid())
  title     String
  done      Boolean  @default(false)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  user      User     @relation(fields: [userId], references: [id])
  userId    String
}
```

2. If adding a relation, update the related model too:
```prisma
model User {
  // ... existing fields
  todos Todo[]
}
```

3. Turn the schema edit into a migration, then restart:
```bash
docker compose exec dev npm run migrate -- --name add_todo
docker compose restart dev
```

**This step is not optional.** Both dev and production run
`prisma migrate deploy`, which applies exactly the SQL files committed in
`prisma/migrations/` and infers nothing from `schema.prisma`. A schema edit
that has not been turned into a migration is invisible to a restart — the
container comes up happily against the old tables and the new field simply
isn't there. `npm run migrate` writes the migration file; commit it alongside
the schema change.

Why not `db push`, which would skip this step? Because production must never
run it: `db push` infers a diff against the live database instead of applying
SQL you reviewed. It does warn and stop when that diff is destructive — dropping
a column needs an explicit `--accept-data-loss` — but that guard is exactly the
flag someone adds to make it work non-interactively in a container, and from
then on the drop is silent. Migrations are reviewable SQL that ship with the
code.

### Reading the authenticated user

Use the `getAuthUser()` helper from `src/lib/auth.ts`. It reads the auth header,
auto-creates the user in the database on first visit, and checks `isActive`:

```ts
import { NextResponse } from 'next/server';
import { getAuthUser, requireAuth, AuthError } from '@/lib/auth';

// Option 1: Optional auth (user may or may not be logged in)
export async function GET(request: Request) {
  const user = await getAuthUser(request);
  return NextResponse.json({ user });
}

// Option 2: Required auth (returns 401 if not logged in)
export async function POST(request: Request) {
  try {
    const user = await requireAuth(request);
    const body = await request.json();
    // user is guaranteed to exist here
    return NextResponse.json({ user, data: body });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
```

**Do not read `x-user-email` directly** — always use `getAuthUser()` or `requireAuth()`.

### Adding an environment variable

There is no central `config.ts`. Declare the variable in `.env.example` for
local dev and in the ECS task definition for production, then read it where
you use it. (A single declaration file was tried and removed: nothing imported it and its
values had drifted out of step with the code that actually read the environment.)

1. Add it to `.env.example` with a comment explaining what it's for (leave value blank)
2. Add the actual value to `.env` (this file is gitignored — safe for secrets)
3. Access it in code via `process.env.YOUR_VAR`. One exception: the Prisma CLI
   reads the datasource URL through its own `env('DATABASE_URL')` helper in
   `prisma.config.ts`. If a variable is needed *only* by the Prisma CLI, that is
   where it goes — everything the app itself reads uses `process.env`
4. For secrets (API keys), never set a default — require it to be explicitly set.
   If a secret is genuinely OPTIONAL, read it with `.trim()` and treat blank as
   "off". This matters more than it looks: AWS Secrets Manager **rejects an
   empty string**, so the only way to ship an optional secret switched off is a
   single space — which is truthy in JavaScript. Without the trim, that space
   is sent to the vendor as a real credential and the feature fails at call
   time while every health signal stays green. Ship a test that fails if the
   trim is removed
5. **Never put secret values in `docker-compose.yml`** — that file is tracked by git

---

## 12-factor configuration

Every value that changes between environments lives in an environment variable.

```ts
// Required — app crashes immediately if missing (good for secrets)
const apiKey = process.env.ANTHROPIC_API_KEY;
if (!apiKey) throw new Error('ANTHROPIC_API_KEY is required');

// Optional — falls back to a safe default
const port = parseInt(process.env.PORT || '3000', 10);
```

- Never hardcode ports, URLs, passwords, or API keys
- Never use `if (NODE_ENV === 'production')` branching — use specific env vars instead
- `.env` is gitignored. Only `.env.example` is committed.

---

## Database (Prisma)

- Schema lives at `prisma/schema.prisma` — only models and the `generator`/`datasource` blocks (no `url`; that lives in `prisma.config.ts`)
- Project-level Prisma config at `prisma.config.ts` (root) — owns the datasource URL, migrations path, and seed command
- Generated client lands at `src/generated/prisma/` (gitignored — `prisma generate` recreates it)
- Client singleton at `src/lib/prisma.ts` — import from there, never create new instances. Internally it wires up `@prisma/adapter-pg` (mandatory in v7) around `DATABASE_URL`
- The adapter is always built via `makePgAdapter()` from `src/lib/pg-adapter.ts` — it auto-enables TLS for AWS RDS hosts (RDS rejects non-SSL connections; skipping this crash-loops production with `P1010` while migrations succeed). Any new script that creates its own Prisma client must use it too
- Seeds at `prisma/seed.ts` — use `upsert` so seeds are safe to run multiple times
- On Stoda, production runs `stoda:boot` from `package.json` (`prisma migrate deploy`, then the compiled seed) on every container start, not the Dockerfile CMD — a step added to one belongs in both. Anything it calls must be in `dependencies`, not `devDependencies`
- Schema changes ship as **committed migrations**. `prisma/migrations/` holds
  the SQL, and both dev and production run `migrate deploy`. Generate one with
  `npm run migrate` — a bare schema edit is NOT picked up by a restart (see
  "Adding a database model")
- Use `@default(cuid())` for IDs, `@default(now())` for timestamps, `@updatedAt` for update tracking

---

## Authentication

Auth is handled in production by an access layer in front of the app, which
signs people in before a request reaches it. The proxy at `src/proxy.ts`
forwards the viewer's email as `x-user-email` for API routes, taken from the
layer `STODA_ACCESS_LAYER` names:

- unset or `cloudflare_access`: Cloudflare Zero Trust's
  `cf-access-authenticated-user-email` header.
- `gcp_iap`: Google Identity-Aware Proxy's signed `x-goog-iap-jwt-assertion`,
  verified by `src/lib/iap.ts` against the `STODA_ACCESS_*` values the platform
  sets. The Cloudflare header is ignored on this layer.
- `none`: no identity; the app is public.

(Next.js 16 renamed the `middleware` convention to `proxy` — same mechanism,
different name.)

In local dev, `AUTH_DEV_BYPASS=true` and `DEV_USER_EMAIL` in docker-compose.yml
simulate a logged-in user.

**Do not add any other auth system** (NextAuth, Auth0, etc.) — the layer-based
approach is intentional.

---

## Dockerfile

The Dockerfile is pre-configured and battle-tested. Key decisions:
- `node:22-alpine` (digest-pinned) — Prisma works on musl because `schema.prisma` declares both `linux-musl` engines in `binaryTargets`. Never install `libc6-compat` or any glibc shim — that breaks the musl engine. (Node ≥22: Next.js 16 needs ≥20.9 and Prisma 7's `@prisma/streams-local` needs ≥22)
- No `npx` — Prisma is called directly via `node node_modules/prisma/build/index.js`
- `HOSTNAME=0.0.0.0` — required for Next.js to accept connections in containers
- No container-level HEALTHCHECK — the deployment infrastructure handles health checks
- Multi-stage build: deps → builder → runner (small final image)
- `deps` stage runs `npm ci --ignore-scripts` so the postinstall (`prisma generate`) doesn't fire before `prisma.config.ts` and `DATABASE_URL` are available; the builder stage runs `prisma generate` explicitly
- `npm run build` also compiles the seed to ESM (`prisma/seed.mjs`, via the `build:seed` script) so it runs in production without devDependencies. ESM is required because the v7 generated client uses `import.meta.url`
- The runner stage strips the global `npm`/`corepack` (never used at runtime; clears most container-scan findings)
- **If your code reads files at runtime** (`fs.readFile`, `process.cwd()` paths — e.g. a `data/` folder), the directory must be `COPY`'d into the runner stage. Next's standalone build only traces imports, not file reads — a missing COPY passes the build and only fails when a user loads the page
- **If a required env var is read at module load** (a top-level `process.env.X` that throws when unset, or an SDK client constructed at import), add a placeholder `ENV` in the builder stage next to `DATABASE_URL` — `next build` evaluates every route module and fails on the missing var

**Do not modify the Dockerfile** unless you know exactly what you're changing and why.

---

## Claude must NOT do

- Use `localhost` or `127.0.0.1` as the server bind address
- Hardcode any port, URL, password, or API key in code
- Commit or reference `.env` files (only `.env.example`)
- Ask the user to install Node, npm, or Postgres locally
- Switch the Dockerfile base image away from Alpine, or install glibc shims (`libc6-compat`) into it
- Remove or bypass `makePgAdapter` in `src/lib/pg-adapter.ts` (production RDS requires it)
- Use `prisma db push` against a production database — production applies committed migrations (see DEPLOYMENT.md)
- Use `npx` in the Dockerfile
- Add NextAuth, Auth0, or any other auth library
- Add complex build tools (webpack, rollup, vite) — Next.js handles bundling
- Add a new env var without also adding it to `.env.example`
- Modify the Dockerfile without explaining exactly what changed and why
- Add Docker Compose services beyond `db` and `dev` without a clear reason
- Use `if (NODE_ENV === 'production')` branching

---

## How Claude should communicate

- Explain every change in plain English, not engineering jargon
- Flag manual steps clearly (e.g., "you'll need to restart: `docker compose restart dev`")
- When changing the database schema, mention that a restart applies the changes
- If multiple approaches exist, pick the simplest and explain the tradeoff in one sentence

---

## Common issues

**App won't start:**
- Run `docker compose down -v && docker compose up dev` to start fresh
- Check that Docker Desktop is running

**Database changes not showing up:**
- Restart the dev container: `docker compose restart dev`
- The schema is pushed automatically on startup

**"Module not found" errors:**
- A new package was added but not installed. Restart: `docker compose restart dev`

**Port already in use:**
- The compose file maps host `3001 → container 3000` and host `5433 → container 5432` to avoid common collisions (host-level Postgres on 5432, other dev servers on 3000). If 3001 or 5433 also collide, change the host side of the mapping in `docker-compose.yml`.
