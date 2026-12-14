import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
} from '../../../../../../../server/next/route-helpers';
import { setDefaultUserAddress } from '../../../../../../../server/services/auth-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, { allowEmptyBody: true });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { id } = await context.params;
  return jsonFromServiceResult(
    setDefaultUserAddress({
      userId: parsed.user.id,
      addressId: Number(id),
    })
  );
}
