import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
  requireAuthUser,
} from '../../../../../server/next/route-helpers';
import { createUserAddress, listUserAddresses } from '../../../../../server/services/auth-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = requireAuthUser(request);
  if ('errorResponse' in auth) return auth.errorResponse;

  return jsonFromServiceResult(listUserAddresses(auth.user.id));
}

export async function POST(request: Request) {
  const parsed = await parseAuthenticatedMutation(request);
  if ('errorResponse' in parsed) return parsed.errorResponse;

  return jsonFromServiceResult(createUserAddress({ userId: parsed.user.id, body: parsed.body }));
}
