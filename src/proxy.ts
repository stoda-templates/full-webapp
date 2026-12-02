import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { jwksKeyLookup, verifyIapAssertion, type KeyLookup } from '@/lib/iap';
import { logger } from '@/lib/logger';

// Authentication middleware.
//
// In production the app sits behind an access layer that signs people in
// before a request reaches it. STODA_ACCESS_LAYER says which one, and this
// proxy forwards the viewer's email as x-user-email on the request so API
// routes can read it:
//
//   unset or cloudflare_access  Cloudflare Zero Trust, which sets
//                               Cf-Access-Authenticated-User-Email.
//   gcp_iap                     Google Identity-Aware Proxy. Only its signed
//                               assertion is trusted, verified against
//                               STODA_ACCESS_AUDIENCES, STODA_ACCESS_ISSUER and
//                               STODA_ACCESS_JWKS_URL, which the platform sets.
//   none, or anything else      No identity: the app is public.
//
// In local development, set AUTH_DEV_BYPASS=true and DEV_USER_EMAIL
// in your .env to simulate a logged-in user.

// One key cache per JWKS URL, kept across requests.
const iapKeys = new Map<string, KeyLookup>();

async function iapEmail(request: NextRequest): Promise<string | null> {
  const token = request.headers.get('x-goog-iap-jwt-assertion');
  const audience = process.env.STODA_ACCESS_AUDIENCES;
  const issuer = process.env.STODA_ACCESS_ISSUER;
  const jwksUrl = process.env.STODA_ACCESS_JWKS_URL;
  if (!audience || !issuer || !jwksUrl) {
    logger.error('STODA_ACCESS_LAYER is gcp_iap but the IAP audience, issuer or JWKS URL is unset');
    return null;
  }
  if (!token) return null;

  let keys = iapKeys.get(jwksUrl);
  if (!keys) {
    keys = jwksKeyLookup(jwksUrl);
    iapKeys.set(jwksUrl, keys);
  }
  const email = await verifyIapAssertion(token, { audience, issuer }, keys);
  if (!email) logger.warn('Rejected an IAP assertion that did not verify');
  return email;
}

async function viewerEmail(request: NextRequest): Promise<string | null> {
  const layer = process.env.STODA_ACCESS_LAYER ?? '';
  if (layer === 'gcp_iap') return iapEmail(request);
  if (layer === '' || layer === 'cloudflare_access') {
    return request.headers.get('cf-access-authenticated-user-email');
  }
  return null;
}

export async function proxy(request: NextRequest) {
  // Safety: never allow dev bypass in production
  if (process.env.AUTH_DEV_BYPASS === 'true' && process.env.NODE_ENV === 'production') {
    throw new Error('FATAL: AUTH_DEV_BYPASS must not be set in production');
  }

  // Clone request headers so we can modify them for downstream route handlers
  const requestHeaders = new Headers(request.headers);

  // Always strip x-user-email from incoming requests to prevent spoofing
  requestHeaders.delete('x-user-email');

  // Local development bypass
  if (process.env.AUTH_DEV_BYPASS === 'true') {
    const devEmail = process.env.DEV_USER_EMAIL;
    if (!devEmail) {
      return NextResponse.json(
        { error: 'DEV_USER_EMAIL must be set when AUTH_DEV_BYPASS is true' },
        { status: 500 }
      );
    }
    requestHeaders.set('x-user-email', devEmail);
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const email = await viewerEmail(request);
  if (email) {
    requestHeaders.set('x-user-email', email);
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // No auth header — let health checks and public routes through
  if (request.nextUrl.pathname.startsWith('/api/health')) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // Protect API routes
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Non-API routes pass through (pages served by Next.js)
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ['/api/:path*'],
};
