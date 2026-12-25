import { can, type Role } from '@/lib/roles';

/** Aturan izin untuk setiap awalan rute yang bisa muncul pada tautan notifikasi. */
const ROUTE_PERMISSIONS: { prefix: string; permission: Parameters<typeof can>[1] }[] = [
  { prefix: '/pemesanan', permission: 'orders.view' },
  { prefix: '/prediksi', permission: 'forecast.view' },
  { prefix: '/laporan', permission: 'reports.view' },
  { prefix: '/pengguna', permission: 'users.manage' },
  { prefix: '/pengaturan', permission: 'settings.system' },
];

/**
 * Menentukan tautan notifikasi yang aman untuk peran pengguna.
 * Bila tautan asli mengarah ke halaman yang tidak boleh diakses peran tersebut
 * (mis. Admin Gudang mendapat notifikasi pesanan), alihkan ke detail barang terkait
 * atau ke halaman cadangan — tidak pernah ke halaman "Akses ditolak".
 */
export function resolveNotificationLink(
  link: string | null | undefined,
  role: Role,
  productId?: string | null,
  fallback: string | null = null
): string | null {
  const safeFallback = productId ? `/barang?produk=${productId}` : fallback;

  if (!link || !link.startsWith('/') || link.startsWith('//')) return safeFallback;

  const path = link.split(/[?#]/)[0];
  const rule = ROUTE_PERMISSIONS.find((item) => path === item.prefix || path.startsWith(`${item.prefix}/`));
  if (rule && !can(role, rule.permission)) return safeFallback;

  return link;
}
