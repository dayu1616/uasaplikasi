import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { getDashboardData } from '@/lib/services/dashboard';
import { DashboardView } from './dashboard-view';

export const metadata = { title: 'Dashboard' };
export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const data = await getDashboardData(user);

  return <DashboardView data={data} user={{ name: user.name, role: user.role }} />;
}
