import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
} from '../../../../../server/next/route-helpers';
import { updateUserProfile } from '../../../../../server/services/auth-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PUT(request: Request) {
  const parsed = await parseAuthenticatedMutation(request);
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const result = await updateUserProfile({
    userId: parsed.user.id,
    body: parsed.body,
  });
  return jsonFromServiceResult(result);
}
