import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
} from '../../../../../server/next/route-helpers';
import { uploadAdminProductImage } from '../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const parsed = await parseAuthenticatedMutation(request, {
    roles: ['admin'],
    maxBytes: 5 * 1024 * 1024,
  });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const result = await uploadAdminProductImage(parsed.body);
  return jsonFromServiceResult(result);
}
