#!/bin/sh
# Boot the REAL production image and prove BEHAVIOUR, not just shape.
#
# WHY THIS EXISTS
# ---------------
# On arrows-replacement (2026-07-22) every gate in use went green — the build
# succeeded, the container booted, migrations applied, ECS reported steady
# state, cloudflared connected, the edge returned its 302 — while the one
# externally-reachable route rejected every legitimate caller. Every one of
# those gates tests SHAPE. None of them tests BEHAVIOUR.
#
# This script is the gate that is not blind. It runs in two places,
# deliberately identical:
#
#   locally, before opening a PR:   sh scripts/boot-test.sh
#   in CI on every PR and push:     .github/workflows/ci.yml
#
# Usage: sh scripts/boot-test.sh [image-tag]   (default: app-ci)
#
# ADDING PROBES FOR YOUR APP
# --------------------------
# The section marked "YOUR APP'S PROBES" near the bottom is where app-specific
# checks go. Good candidates, in rough order of value:
#
#   - Every route a non-browser caller can reach: prove the control BY
#     CONTRAST (right credential -> 200, wrong -> 401, absent -> 401). A route
#     that 401s everyone looks identical to a healthy one from the outside.
#   - Anything that can be "present but not working". If your app shells out to
#     a browser, a binary, or a font, assert it actually STARTS — not that the
#     file exists. A capability that degrades silently will deploy green.
#   - Any URL/input guard: point it at something it must refuse and assert the
#     refusal status.
#   - Any optional secret: boot with the value you actually ship (often a
#     single space) and assert the degraded path is the honest one.
set -eu

IMAGE="${1:-app-ci}"

NET=bt-net
DB=bt-db
APP=bt-app
APP2=bt-app-again
CURL=curlimages/curl:8.11.1
USER_EMAIL='ci-user@example.com'
# Kept out of the URLs below so secret scanners don't flag a password in a URI.
DB_PASSWORD=postgres

BOOT_TMP=""
cleanup() {
  docker rm -f "$APP" "$APP2" "$DB" >/dev/null 2>&1 || true
  docker network rm "$NET" >/dev/null 2>&1 || true
  if [ -n "$BOOT_TMP" ]; then rm -rf "$BOOT_TMP"; fi
}
trap cleanup EXIT
cleanup
BOOT_TMP=$(mktemp -d)

docker network create "$NET" >/dev/null

docker run -d --name "$DB" --network "$NET" \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD="$DB_PASSWORD" -e POSTGRES_DB=app \
  postgres:16-alpine >/dev/null

# Wait on a real readiness signal, never a fixed sleep.
i=0
while [ "$i" -lt 30 ]; do
  docker exec "$DB" pg_isready -U postgres >/dev/null 2>&1 && break
  i=$((i + 1)); sleep 2
done
docker exec "$DB" pg_isready -U postgres >/dev/null 2>&1 \
  || { echo "FAIL: postgres never became ready"; exit 1; }

boot() {  # boot <container-name>
  name=$1
  # NODE_ENV=production is baked into the image and AUTH_DEV_BYPASS is never
  # set, so src/proxy.ts behaves exactly as it does behind Cloudflare Access.
  # Add your app's env here — and prefer the values you actually SHIP, so the
  # test exercises the real configuration rather than a convenient one.
  docker run -d --name "$name" --network "$NET" \
    -e DATABASE_URL=postgresql://postgres:${DB_PASSWORD}@$DB:5432/app \
    "$IMAGE" >/dev/null

  i=0
  while [ "$i" -lt 60 ]; do
    # Capture THEN grep. Under `set -o pipefail`, `docker logs | grep -q`
    # races: grep exits at the first match, the producer dies of SIGPIPE, and
    # the pipeline reports failure with the string present. This bit
    # revops-agents (2026-08-07) after weeks of passing.
    logs=$(docker logs "$name" 2>&1 || true)
    case "$logs" in *"Ready in"*|*"started server on"*) return 0 ;; esac
    case "$logs" in *"Seed failed"*|*"Error:"*) break ;; esac
    i=$((i + 1)); sleep 2
  done
  echo "FAIL: $name never reported Ready"
  docker logs "$name" 2>&1 | tail -40
  return 1
}

code() {  # code <path> [curl args...]
  path=$1; shift
  docker run --rm --network "$NET" "$CURL" \
    -s -o /dev/null -w '%{http_code}' "$@" "http://$APP:3000$path"
}
body() {  # body <path> [curl args...]
  path=$1; shift
  docker run --rm --network "$NET" "$CURL" -s "$@" "http://$APP:3000$path"
}
expect() {  # expect <label> <want> <got>
  if [ "$3" != "$2" ]; then
    echo "FAIL: $1 expected $2, got $3"
    docker logs "$APP" 2>&1 | tail -30
    exit 1
  fi
  echo "ok: $1 -> $3"
}
contains() {  # contains <label> <needle> <haystack>
  case "$3" in
    *"$2"*) echo "ok: $1 (contains '$2')" ;;
    *) echo "FAIL: $1 did not contain '$2'"; printf '%s\n' "$3" | head -20; exit 1 ;;
  esac
}

boot "$APP"

# ── the boot chain itself ───────────────────────────────────────────────
# The CMD is `migrate deploy && seed && server.js`. A break in any link exits
# the essential container, which ECS may still briefly report as steady.
logs=$(docker logs "$APP" 2>&1 || true)
contains "boot chain applied migrations" "migration" "$logs"
contains "boot chain ran the seed" "Seed complete." "$logs"
echo "ok: migrate deploy -> seed -> server"

# ── liveness ────────────────────────────────────────────────────────────
expect "/api/health" 200 "$(code /api/health)"
contains "/api/health reports the DB connected" '"db":"connected"' "$(body /api/health)"

# ── the identity boundary (THE control) ─────────────────────────────────
# src/proxy.ts DELETES any inbound x-user-email and re-sets it only from the
# access layer's own header (Cloudflare's by default; on gcp_iap, only a
# verified IAP assertion — src/lib/iap.test.ts covers that verification). If a
# forged header ever authenticates, anyone who reaches the origin can
# impersonate anyone. Assert it by contrast.
#
# The template ships no authenticated route, so there is nothing to probe yet.
# THE MOMENT YOU ADD ONE, add all three lines for it here:
#
#   expect "GET /api/<route> unauthenticated"  401 "$(code /api/<route>)"
#   expect "GET /api/<route> forged header"    401 "$(code /api/<route> -H "x-user-email: $USER_EMAIL")"
#   expect "GET /api/<route> Access header"    200 "$(code /api/<route> -H "cf-access-authenticated-user-email: $USER_EMAIL")"

# ── pages are served (Access gates them at the EDGE, not here) ──────────
# src/proxy.ts matches /api/:path* only, so pages are deliberately reachable
# at the origin. Asserting 200 documents that as intended rather than a bug:
# in production the Cloudflare Access application is what protects them.
expect "GET / renders" 200 "$(code /)"

# ── YOUR APP'S PROBES ───────────────────────────────────────────────────
# See the header comment for what belongs here.

# ── no swallowed errors ─────────────────────────────────────────────────
# A task can be "healthy" to ECS while a background worker never started.
logs=$(docker logs "$APP" 2>&1 || true)
case "$logs" in
  *UnhandledPromiseRejection*|*"Unhandled rejection"*|*ERR_MODULE_NOT_FOUND*)
    echo "FAIL: error in container log"; printf '%s\n' "$logs" | tail -40; exit 1 ;;
esac
echo "ok: container log clean"

# ── seed idempotence ────────────────────────────────────────────────────
# Every push to main starts a new task, which re-runs migrate deploy and the
# seed against a database that already has rows. Both must be no-ops.
boot "$APP2"
logs2=$(docker logs "$APP2" 2>&1 || true)
contains "redeploy re-ran the seed cleanly" "Seed complete." "$logs2"
case "$logs2" in
  *"Seed failed"*) echo "FAIL: second boot's seed failed on existing rows"; exit 1 ;;
esac
echo "ok: redeploy is a no-op on a non-empty database"

# ── stoda:boot, run the way Stoda runs it ───────────────────────────────
# Stoda never runs this image's CMD; on every container start it runs
# package.json's "stoda:boot" as `sh -c`, from /app, with node_modules/.bin on
# PATH. This runs that declared string in the pruned production image against
# an empty database: two boots at once (replicas starting together), then a
# third on the migrated database, which must be a no-op. Stoda's real image
# shape (Debian slim base, Stoda's own build) is covered by Aegis's
# server-artifact Prisma integration test, not here.
BOOT=$(docker run --rm -i --entrypoint node "$IMAGE" \
  -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).scripts["stoda:boot"] ?? ""' \
  < "$(dirname "$0")/../package.json")
[ -n "$BOOT" ] || { echo "FAIL: package.json has no stoda:boot script"; exit 1; }
docker exec "$DB" createdb -U postgres stoda_boot

stoda_boot() {  # stoda_boot <output-file>
  docker run --rm --network "$NET" -w /app \
    -e DATABASE_URL=postgresql://postgres:${DB_PASSWORD}@$DB:5432/stoda_boot \
    -e BOOT="$BOOT" --entrypoint sh "$IMAGE" \
    -c 'PATH=/app/node_modules/.bin:$PATH exec sh -c "$BOOT"' >"$1" 2>&1
}
check_boot() {  # check_boot <label> <exit-code> <output-file>
  if [ "$2" -ne 0 ]; then
    echo "FAIL: stoda:boot exited $2 on the $1 run"; tail -40 "$3"; exit 1
  fi
  contains "stoda:boot ran the seed ($1 run)" "Seed complete." "$(cat "$3")"
}

stoda_boot "$BOOT_TMP/boot-a.log" & pid_a=$!
stoda_boot "$BOOT_TMP/boot-b.log" & pid_b=$!
rc_a=0; wait "$pid_a" || rc_a=$?
rc_b=0; wait "$pid_b" || rc_b=$?
check_boot "first concurrent" "$rc_a" "$BOOT_TMP/boot-a.log"
check_boot "second concurrent" "$rc_b" "$BOOT_TMP/boot-b.log"
rc_c=0; stoda_boot "$BOOT_TMP/boot-c.log" || rc_c=$?
check_boot "repeat" "$rc_c" "$BOOT_TMP/boot-c.log"
echo "ok: stoda:boot exits 0, concurrently and on re-run"

echo
echo "ALL PROBES PASSED"
