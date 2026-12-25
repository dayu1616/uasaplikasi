import { requireApiUser, handleRouteError, ok } from '@/lib/api';
import { countUnread, markNotificationRead } from '@/lib/services/notifications';

export async function PATCH(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  try {
    const { id } = await context.params;
    await markNotificationRead(auth.user.id, id);
    return ok({ unread: await countUnread(auth.user.id) });
  } catch (error) {
    return handleRouteError('notifications/read', error);
  }
}
