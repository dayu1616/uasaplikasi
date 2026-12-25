import type { NextRequest } from 'next/server';
import { requireApiUser, handleRouteError, ok, fail } from '@/lib/api';
import { parseReportRange } from '@/lib/report-range';
import { getReportData } from '@/lib/services/reports';

export async function GET(request: NextRequest) {
  const auth = await requireApiUser(['ADMIN', 'MANAGER']);
  if (auth.error) return auth.error;

  const parsed = parseReportRange(request.nextUrl.searchParams.get('from'), request.nextUrl.searchParams.get('to'));
  if (!parsed.ok) return fail(parsed.error, 422, parsed.fields);

  try {
    return ok(await getReportData(parsed));
  } catch (error) {
    return handleRouteError('reports/get', error);
  }
}
