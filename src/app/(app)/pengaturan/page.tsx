import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { can } from '@/lib/roles';
import { getSettings } from '@/lib/settings';
import { SettingsView } from './settings-view';

export const metadata = { title: 'Pengaturan' };
export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const settings = can(user.role, 'settings.system') ? await getSettings() : null;

  return (
    <SettingsView
      user={{
        id: user.id,
        username: user.username,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt.toISOString(),
      }}
      settings={settings}
    />
  );
}
