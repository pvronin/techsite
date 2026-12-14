import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
} from '../../../../../server/next/route-helpers';
import { createAdminBrand } from '../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  return jsonFromServiceResult(createAdminBrand(parsed.body), {
    invalidateCacheOnSuccess: true,
  });
}
