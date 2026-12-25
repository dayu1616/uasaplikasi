import { requireApiUser, handleRouteError, ok } from '@/lib/api';
import { getNotificationsForUser } from '@/lib/services/notifications';

export async function GET() {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  try {
    return ok(await getNotificationsForUser(auth.user.id));
  } catch (error) {
    return handleRouteError('notifications/list', error);
  }
}
