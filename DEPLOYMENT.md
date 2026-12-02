# Taking a vibe-coded app to production

Checklist for deploying an app built from this template to the standard
pattern: **ECS Fargate (ARM64) + cloudflared tunnel + Cloudflare Zero Trust
SSO + RDS Postgres**, Terraform-managed, GitHub Actions deploy. If your org
has already deployed a sibling app on this pattern, copy its Terraform and
workflows and change the minimum — don't start from scratch.

## 1. Classify the app (read code, don't assume)

| Axis | How to check |
|---|---|
| Database? | `prisma/schema.prisma` has models → small RDS instance (e.g. `db.t4g.micro`) |
| DB extensions? | `Unsupported("...")` types in the schema → `CREATE EXTENSION` in the boot CMD |
| Background jobs? | scheduled scripts / `scripts/` dir → separate task defs (else build none of it) |
| Inbound webhooks? | routes a third-party service must call (Slack events, payment callbacks) — keep an **explicit inventory** of them. Each gets a path-scoped Cloudflare Access **bypass** app ONLY if the route verifies the caller's signature itself. Never bypass a route merely because it's an unauthenticated POST — everything not on the inventory stays behind SSO |
| Secret inventory | every `process.env.*` read, plus the `env('...')` reads in `prisma.config.ts`, + `.env.example` |
| Runtime file reads | grep for `process.cwd()` / `fs.read` → each dir needs a runner-stage `COPY` |

## 2. Pre-deploy app changes (this template already ships the rest)

- [ ] **Adopt versioned migrations — BEFORE the first deploy** (an empty
      database means the baseline applies with zero cutover; never `db push`
      in prod). In a clean container (`migrate diff` only prints SQL to
      stdout — creating the directory and redirecting are your job):

      ```bash
      DIR="prisma/migrations/$(date +%Y%m%d%H%M%S)_init"
      mkdir -p "$DIR"
      prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script \
        > "$DIR/migration.sql"
      ```

      Also add `prisma/migrations/migration_lock.toml` (a separate tracked
      file containing `provider = "postgresql"` — no tool generates it for
      you here). Then switch the Dockerfile CMD and compose dev command from
      `db push` to `migrate deploy`. Existing local dev volumes need one
      `docker compose down -v`.
- [ ] **If a database initialized by `db push` already exists** (adopting
      migrations after the app is live), baseline it ONCE instead of wiping:
      run `prisma migrate resolve --applied <timestamp>_init` (the folder name
      generated above) against that database, then use `migrate deploy` as
      normal. Without this, the init migration tries to re-create tables that
      already exist.
- [ ] Placeholder builder-stage `ENV` for every module-load `required(...)` var
      (`next build` evaluates every route module).
- [ ] Runner-stage `COPY` for every runtime-read directory.
- [ ] Verify locally: fresh `docker compose down -v && docker compose up dev`
      boots clean, and `docker build .` succeeds.

## 3. Provision (from a branch, before merging)

- [ ] If subnets share a VPC with other apps, **list existing CIDRs first and
      pick a genuinely free block** — Terraform does not pre-check overlap and
      fails late at apply, after creating half the stack.
- [ ] `terraform apply` the AWS module first, then the Cloudflare module
      (tunnel, proxied DNS CNAME, Access SSO app).
- [ ] Set ALL secrets before the first deploy (a container that boots without
      a real secret crash-loops). Pipe the tunnel token from the Cloudflare
      stack output; supply human secrets from files, never shell history.
      Verify none is still a placeholder (loop printing only ✅/❌, never values).
- [ ] Keep the deploy role's OIDC trust scoped to `ref:refs/heads/main`, and
      keep it write-only on secrets (`PutSecretValue`, no `GetSecretValue`).

## 4. Deploy + verify (a green pipeline is not proof)

- [ ] Merge → the deploy workflow (native arm64 runner) builds, pushes, and
      rolls ECS. Assert the built image architecture in CI.
- [ ] **Verify the origin, not the edge:** ECS `running/desired = 1/1` and
      *stays* there; app log shows `migrate deploy` → `Seed complete.` →
      `✓ Ready`; cloudflared shows sustained `Registered tunnel connection`.
      The edge `302` to Cloudflare Access proves only DNS + the SSO gate — it
      looks identical whether the origin is healthy or crash-looping.
- [ ] Security posture: no ALB, no public IP on the task, egress-only app
      security group, RDS `publicly_accessible = false`, DNS proxied, one
      Access app covering the whole hostname.
- [ ] Turn on branch protection for `main`.

## 5. Record it

Write down anything that deviated from this checklist. If you had to re-derive
a known pitfall, this template is missing a backport — fix the template, not
just the app.
