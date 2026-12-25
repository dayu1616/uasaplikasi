import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { guardPermission } from '@/lib/page-guard';
import { getNotificationsForUser } from '@/lib/services/notifications';
import { NotificationsView } from './notifications-view';

export const metadata = { title: 'Notifikasi' };
export const dynamic = 'force-dynamic';

export default async function NotificationsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  guardPermission(user.role, 'notifications.view', '/notifikasi');

  const payload = await getNotificationsForUser(user.id);

  return <NotificationsView initialData={payload} role={user.role} />;
}
