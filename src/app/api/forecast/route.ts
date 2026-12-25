import { requireApiUser, handleRouteError, ok } from '@/lib/api';
import { getForecastPayload } from '@/lib/services/forecast';

export async function GET() {
  const auth = await requireApiUser(['ADMIN', 'MANAGER', 'PURCHASING']);
  if (auth.error) return auth.error;
  try {
    return ok(await getForecastPayload());
  } catch (error) {
    return handleRouteError('forecast/list', error);
  }
}
