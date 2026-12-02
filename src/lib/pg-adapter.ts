import { PrismaPg } from '@prisma/adapter-pg';

/**
 * Build the node-postgres driver adapter, turning on TLS when the target is
 * AWS RDS.
 *
 * RDS Postgres 15+ ships with `rds.force_ssl = 1`, so a NON-SSL connection is
 * rejected by the server (Prisma surfaces it as P1010 "denied access").
 * Prisma's migration engine negotiates SSL on its own — which is why
 * `db push` / `migrate deploy` succeed — but the `pg` driver behind this
 * adapter defaults to NO SSL. Without this helper, every adapter write (the
 * boot-time seed, the login `user.upsert`, and all runtime queries) fails
 * against RDS even though the schema step works, producing a crash-loop that
 * has hit every production deploy from this template (rosedale, sage,
 * im-score).
 *
 * SSL is only enabled for RDS hosts (or when `DATABASE_SSL=true` is set
 * explicitly), because the local-dev Postgres in docker-compose does not serve
 * TLS. `rejectUnauthorized: false` encrypts the connection without verifying
 * the RDS certificate authority — acceptable because the database is only
 * reachable from the app's own security group inside a private subnet. To
 * verify the CA instead, bundle the RDS global cert and pass `ssl: { ca }`.
 */
export function makePgAdapter(databaseUrl: string) {
  let useSsl = process.env.DATABASE_SSL === 'true';
  try {
    if (new URL(databaseUrl).hostname.endsWith('.rds.amazonaws.com')) useSsl = true;
  } catch {
    // databaseUrl is not a parseable URL — fall back to the env flag only.
  }

  return useSsl
    ? new PrismaPg({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } })
    : new PrismaPg({ connectionString: databaseUrl });
}
