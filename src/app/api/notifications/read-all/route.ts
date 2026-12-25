import { requireApiUser, handleRouteError, ok } from '@/lib/api';
import { getNotificationsForUser, markAllNotificationsRead } from '@/lib/services/notifications';

export async function POST() {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  try {
    await markAllNotificationsRead(auth.user.id);
    const payload = await getNotificationsForUser(auth.user.id);
    return ok(payload);
  } catch (error) {
    return handleRouteError('notifications/read-all', error);
  }
}
