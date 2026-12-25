import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { guardPermission } from '@/lib/page-guard';
import { listUsers } from '@/lib/services/users';
import { UsersView } from './users-view';

export const metadata = { title: 'Pengguna' };
export const dynamic = 'force-dynamic';

export default async function UsersPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  guardPermission(user.role, 'users.manage', '/pengguna');

  const users = await listUsers();

  return <UsersView initialUsers={users} currentUserId={user.id} />;
}
