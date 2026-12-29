import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { can } from '@/lib/roles';
import { getSettings } from '@/lib/settings';
import { getSettingsOverview } from '@/lib/services/settings';
import { SettingsView } from './settings-view';

export const metadata = { title: 'Pengaturan' };
export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const canManage = can(user.role, 'settings.system');
  // Nilai tersimpan ditampilkan untuk semua peran (hanya-baca); data dampak produk
  // hanya dimuat untuk Admin Sistem yang boleh mengubah pengaturan.
  const saved = await getSettings();
  const overview = canManage ? await getSettingsOverview() : null;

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
      settings={overview?.settings ?? saved}
      impactProducts={overview?.products ?? []}
      historyProductCount={overview?.historyProductCount ?? 0}
    />
  );
}
