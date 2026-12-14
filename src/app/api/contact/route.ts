import {
  jsonFromServiceResult,
  parseJsonBodyWithLimit,
  verifyNextCsrfOrigin,
} from '../../../../server/next/route-helpers';
import { submitPublicContactMessage } from '../../../../server/services/account-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const parsed = await parseJsonBodyWithLimit(request);
  if ('errorResponse' in parsed) return parsed.errorResponse;

  return jsonFromServiceResult(submitPublicContactMessage(parsed.data));
}
