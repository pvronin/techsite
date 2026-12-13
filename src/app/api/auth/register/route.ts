import { handleApiRequest } from '../../../../../server/next/api-handler';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return handleApiRequest(request);
}
