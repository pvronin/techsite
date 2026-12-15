import {
  getNextClientIp,
  isLocalNextBootstrapRequest,
  jsonFromServiceResult,
  parseJsonBodyWithLimit,
  verifyNextCsrfOrigin,
} from '../../../../../server/next/route-helpers';
import { bootstrapFirstAdmin } from '../../../../../server/services/auth-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const parsed = await parseJsonBodyWithLimit(request);
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const result = await bootstrapFirstAdmin({
    body: parsed.data,
    clientIp: getNextClientIp(request),
    isLocalRequest: isLocalNextBootstrapRequest(request),
  });
  return jsonFromServiceResult(result, { request, invalidateCacheOnSuccess: true });
}
