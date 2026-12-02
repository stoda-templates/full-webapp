// Verifies the identity Google Identity-Aware Proxy signs into each request
// (x-goog-iap-jwt-assertion). The unsigned x-goog-authenticated-user-* headers
// are never trusted: Google documents them as forgeable by anyone who reaches
// the origin some other way.
// https://cloud.google.com/iap/docs/signed-headers-howto

export type IapConfig = {
  audience: string; // /projects/<number>/global/backendServices/<id>
  issuer: string; // https://cloud.google.com/iap
};

export type KeyLookup = (kid: string) => Promise<CryptoKey | null>;

// Google's documented clock-skew allowance for exp and iat.
const SKEW_SECONDS = 30;

function decodeSegment(segment: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
}

// Returns the signed-in user's email, or null for anything that doesn't verify.
export async function verifyIapAssertion(
  token: string,
  config: IapConfig,
  getKey: KeyLookup,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<string | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  try {
    header = decodeSegment(parts[0]);
    payload = decodeSegment(parts[1]);
  } catch {
    return null;
  }
  if (header.alg !== 'ES256' || typeof header.kid !== 'string') return null;

  const key = await getKey(header.kid);
  if (!key) return null;
  // A JWT's ES256 signature is raw r||s, which is the form Web Crypto verifies.
  const signed = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    Buffer.from(parts[2], 'base64url'),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!signed) return null;

  if (payload.iss !== config.issuer || payload.aud !== config.audience) return null;
  if (typeof payload.exp !== 'number' || payload.exp + SKEW_SECONDS < nowSeconds) return null;
  if (typeof payload.iat !== 'number' || payload.iat - SKEW_SECONDS > nowSeconds) return null;
  if (typeof payload.email !== 'string' || payload.email === '') return null;
  return payload.email;
}

type Jwks = { keys?: Array<JsonWebKey & { kid?: string }> };

// Google rotates IAP's keys, so an unknown kid triggers a refetch. Attempts,
// failed ones included, are spaced at least a minute apart so neither a flood of
// forged kids nor an unreachable key endpoint turns into a fetch per request.
export function jwksKeyLookup(
  jwksUrl: string,
  fetchJwks: (url: string) => Promise<Jwks> = async (url) => {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) throw new Error(`JWKS fetch returned ${res.status}`);
    return res.json();
  },
  maxAgeMs = 60 * 60 * 1000,
  minRefetchMs = 60 * 1000,
): KeyLookup {
  let keys = new Map<string, CryptoKey>();
  let attemptedAt = -Infinity;

  async function refresh() {
    const body = await fetchJwks(jwksUrl);
    const next = new Map<string, CryptoKey>();
    for (const jwk of body.keys ?? []) {
      if (!jwk.kid || jwk.kty !== 'EC' || jwk.crv !== 'P-256') continue;
      const { kty, crv, x, y } = jwk;
      next.set(
        jwk.kid,
        await crypto.subtle.importKey('jwk', { kty, crv, x, y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, [
          'verify',
        ]),
      );
    }
    keys = next;
  }

  return async (kid) => {
    const age = Date.now() - attemptedAt;
    if (age > maxAgeMs || (!keys.has(kid) && age > minRefetchMs)) {
      attemptedAt = Date.now();
      try {
        await refresh();
      } catch {
        // Keep serving the keys already held; a key we don't have fails closed.
      }
    }
    return keys.get(kid) ?? null;
  };
}
