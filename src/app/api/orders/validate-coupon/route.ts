import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
} from '../../../../../server/next/route-helpers';
import { validateCouponForUser } from '../../../../../server/services/account-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const parsed = await parseAuthenticatedMutation(request);
  if ('errorResponse' in parsed) return parsed.errorResponse;

  return jsonFromServiceResult(
    validateCouponForUser({ userId: parsed.user.id, body: parsed.body })
  );
}
