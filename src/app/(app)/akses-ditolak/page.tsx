import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, Home, LockKeyhole, Settings, ShieldCheck } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { ALL_ROLES, PERMISSION_LABEL, ROLE_META, can, isRole, rolesWithPermission, type Permission, type Role } from '@/lib/roles';
import { cn } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { RoleBadge } from '@/components/ui/badge';
import { buttonStyles } from '@/components/ui/button';

export const metadata = { title: 'Akses Ditolak' };
export const dynamic = 'force-dynamic';

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/barang': 'Data Barang',
  '/prediksi': 'Prediksi Stok',
  '/pemesanan': 'Pemesanan',
  '/pemasok': 'Pemasok',
  '/gerai': 'Stok per Gerai',
  '/dampak': 'Dampak Bisnis',
  '/laporan': 'Laporan',
  '/notifikasi': 'Notifikasi',
  '/pengguna': 'Pengguna',
  '/pengaturan': 'Pengaturan',
};

function safeFrom(value: unknown): string {
  return typeof value === 'string' && value in PAGE_TITLES ? value : '/dashboard';
}

export default async function AccessDeniedPage({
  searchParams,
}: {
  searchParams: Promise<{ dari?: string | string[]; izin?: string | string[] }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const params = await searchParams;
  const from = safeFrom(params.dari);
  const permissionKey = typeof params.izin === 'string' && params.izin in PERMISSION_LABEL ? (params.izin as Permission) : null;
  const role: Role = isRole(user.role) ? user.role : 'ADMIN';
  const meta = ROLE_META[role];

  // Bila ternyata pengguna berhak (mis. peran baru saja diubah), antar ke halaman tujuan.
  if (from !== '/dashboard' && permissionKey && can(role, permissionKey)) redirect(from);

  const pageTitle = PAGE_TITLES[from] ?? 'Halaman tersebut';
  const allowedRoles = permissionKey ? rolesWithPermission(permissionKey) : [];
  const permissionLabel = permissionKey ? PERMISSION_LABEL[permissionKey] : null;
  const ownPages = Object.entries(PAGE_TITLES).filter(([href]) => {
    if (href === '/dashboard' || href === '/pengaturan') return true;
    if (href === '/barang') return can(role, 'products.view');
    if (href === '/prediksi') return can(role, 'forecast.view');
    if (href === '/pemesanan') return can(role, 'orders.view');
    if (href === '/pemasok') return can(role, 'suppliers.view');
    if (href === '/gerai') return can(role, 'stores.view');
    if (href === '/dampak') return can(role, 'impact.view');
    if (href === '/laporan') return can(role, 'reports.view');
    if (href === '/notifikasi') return can(role, 'notifications.view');
    if (href === '/pengguna') return can(role, 'users.manage');
    return false;
  });

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-gradient-to-br from-primary-100 via-accent-50 to-transparent blur-2xl" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#e1251b] via-primary to-accent" aria-hidden="true" />
        <div className="relative flex flex-col items-start gap-5 p-6 sm:p-8">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sidebar-700 via-primary to-[#7c6cf0] text-white shadow-primary" aria-hidden="true">
              <LockKeyhole className="h-7 w-7" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Akses terbatas</p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-[-0.02em] text-ink sm:text-3xl">
                Halaman ini tidak tersedia untuk peran Anda
              </h1>
            </div>
          </div>

          <p className="max-w-2xl text-md leading-relaxed text-ink-2">
            Anda masuk sebagai <span className="font-bold text-ink">{meta.label}</span>
            {permissionLabel ? (
              <>
                , sedangkan halaman <span className="font-bold text-ink">{pageTitle}</span> memerlukan izin{' '}
                <span className="font-semibold text-ink">&ldquo;{permissionLabel}&rdquo;</span>.
              </>
            ) : (
              <>
                , dan peran ini tidak memiliki izin untuk membuka halaman <span className="font-bold text-ink">{pageTitle}</span>.
              </>
            )}{' '}
            Tidak ada data yang ditampilkan atau diubah.
          </p>

          {allowedRoles.length > 0 ? (
            <div className="w-full rounded-panel border border-line bg-inset/70 p-4">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.1em] text-ink-3">
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                Peran yang dapat membuka {pageTitle}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {allowedRoles.map((allowedRole) => (
                  <span
                    key={allowedRole}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-pill border px-3 py-1 text-xs font-semibold',
                      allowedRole === role ? 'border-primary bg-primary text-white' : ROLE_META[allowedRole].badgeClass
                    )}
                  >
                    {ROLE_META[allowedRole].label}
                    {allowedRole === role ? <span className="text-white/80">(Anda)</span> : null}
                  </span>
                ))}
              </div>
              <p className="mt-3 text-sm leading-relaxed text-ink-2">
                Butuh akses ke halaman ini? Hubungi Admin Sistem untuk meninjau peran akun Anda. Perubahan peran langsung berlaku
                pada sesi berikutnya tanpa perlu keluar.
              </p>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/dashboard" className={buttonStyles({ size: 'md' })}>
              <Home className="h-4 w-4" aria-hidden="true" />
              Kembali ke Dashboard
            </Link>
            <Link href="/pengaturan" className={buttonStyles({ variant: 'secondary', size: 'md' })}>
              <Settings className="h-4 w-4" aria-hidden="true" />
              Buka Pengaturan Akun
            </Link>
          </div>
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.01em] text-ink">Yang dapat Anda akses</h2>
            <p className="mt-0.5 text-sm text-ink-2">
              Peran <span className="font-semibold text-ink">{meta.label}</span>: {meta.description}
            </p>
          </div>
          <RoleBadge role={role} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {ownPages.map(([href, title]) => (
            <Link
              key={href}
              href={href}
              className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-white px-3.5 py-1.5 text-sm font-semibold text-ink-2 transition-colors hover:border-primary-100 hover:bg-primary-50 hover:text-primary-700"
            >
              <ArrowLeft className="h-3.5 w-3.5 rotate-180" aria-hidden="true" />
              {title}
            </Link>
          ))}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-ink-3">
          Matriks akses lengkap untuk seluruh peran ({ALL_ROLES.map((item) => ROLE_META[item].shortLabel).join(', ')}) dapat dilihat
          di halaman Pengaturan oleh Admin Sistem.
        </p>
      </Card>
    </div>
  );
}
