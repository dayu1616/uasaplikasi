import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { countUnread } from '@/lib/services/notifications';
import { AppShell } from '@/components/layout/app-shell';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const unread = await countUnread(user.id).catch(() => 0);

  return (
    <AppShell
      user={{
        id: user.id,
        username: user.username,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt.toISOString(),
      }}
      unread={unread}
    >
      {children}
    </AppShell>
  );
}
