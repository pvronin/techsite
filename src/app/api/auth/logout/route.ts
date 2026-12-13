import { NextResponse } from 'next/server';
import {
  clearNextSessionCookie,
  verifyNextCsrfOrigin,
} from '../../../../../server/next/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const response = NextResponse.json({ ok: true });
  clearNextSessionCookie(response, request);
  return response;
}
