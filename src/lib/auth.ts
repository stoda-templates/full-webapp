import { prisma } from './prisma';

// Get the authenticated user from the request.
// The middleware sets x-user-email from Cloudflare Zero Trust headers
// (or from DEV_USER_EMAIL in local development).
//
// This function auto-creates users on first visit via upsert.
// Returns null if no auth header is present.

export async function getAuthUser(request: Request) {
  const email = request.headers.get('x-user-email');
  if (!email) return null;

  // Auto-create user on first visit, return existing user on subsequent visits
  const user = await prisma.user.upsert({
    where: { email },
    update: { updatedAt: new Date() },
    create: {
      email,
      name: email.split('@')[0],
      role: 'user',
    },
  });

  if (!user.isActive) return null;

  return user;
}

// Same as getAuthUser but returns a 401 response if not authenticated.
// Use this in API routes that require a logged-in user.
export async function requireAuth(request: Request) {
  const user = await getAuthUser(request);
  if (!user) {
    throw new AuthError('Unauthorized');
  }
  return user;
}

export class AuthError extends Error {
  status = 401;
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}
