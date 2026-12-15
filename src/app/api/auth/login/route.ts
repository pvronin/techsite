import { NextResponse } from 'next/server';
import {
  attachSessionCookie,
  getNextClientIp,
  parseJsonBodyWithLimit,
  verifyNextCsrfOrigin,
} from '../../../../../server/next/route-helpers';
import { loginWithCredentials } from '../../../../../server/services/auth-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const parsed = await parseJsonBodyWithLimit(request, 64 * 1024);
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const result = await loginWithCredentials({
    body: parsed.data,
    clientIp: getNextClientIp(request),
    userAgent: request.headers.get('user-agent') || undefined,
  });

  const response = NextResponse.json(result.body, { status: result.status });
  if (result.headers) {
    for (const [key, val] of Object.entries(result.headers)) {
      response.headers.set(key, val);
    }
  }
  if (result.sessionToken) {
    attachSessionCookie(response, result.sessionToken, request);
  }
  return response;
}
