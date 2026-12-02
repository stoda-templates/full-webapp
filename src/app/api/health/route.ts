import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// Required health check endpoint — used by deployment infrastructure
// to verify the app and database are reachable. Do not remove.
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: 'ok', db: 'connected' });
  } catch {
    return NextResponse.json(
      { status: 'error', db: 'unreachable' },
      { status: 503 }
    );
  }
}
