/** Peran, hak akses, dan label yang dipakai bersama server & klien. */

export type Role = 'ADMIN' | 'MANAGER' | 'WAREHOUSE' | 'PURCHASING';

export const ALL_ROLES: Role[] = ['ADMIN', 'MANAGER', 'WAREHOUSE', 'PURCHASING'];

export type Permission =
  | 'products.view'
  | 'products.create'
  | 'products.edit'
  | 'products.delete'
  | 'stock.manage'
  | 'sales.record'
  | 'forecast.view'
  | 'orders.view'
  | 'orders.create'
  | 'orders.approve'
  | 'orders.cancel'
  | 'orders.receive'
  | 'reports.view'
  | 'suppliers.view'
  | 'stores.view'
  | 'impact.view'
  | 'notifications.view'
  | 'users.manage'
  | 'settings.system';

const PERMISSIONS: Record<Role, Permission[]> = {
  ADMIN: [
    'products.view',
    'products.create',
    'products.edit',
    'products.delete',
    'stock.manage',
    'sales.record',
    'forecast.view',
    'orders.view',
    'orders.create',
    'orders.approve',
    'orders.cancel',
    'orders.receive',
    'reports.view',
    'suppliers.view',
    'stores.view',
    'impact.view',
    'notifications.view',
    'users.manage',
    'settings.system',
  ],
  MANAGER: [
    'products.view',
    'forecast.view',
    'orders.view',
    'orders.approve',
    'orders.cancel',
    'reports.view',
    'suppliers.view',
    'stores.view',
    'impact.view',
    'notifications.view',
  ],
  WAREHOUSE: [
    'products.view',
    'products.create',
    'products.edit',
    'stock.manage',
    'sales.record',
    'stores.view',
    'notifications.view',
  ],
  PURCHASING: [
    'products.view',
    'forecast.view',
    'orders.view',
    'orders.create',
    'orders.cancel',
    'orders.receive',
    'suppliers.view',
    'impact.view',
    'notifications.view',
  ],
};

export function can(role: Role | string | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return PERMISSIONS[role as Role]?.includes(permission) ?? false;
}

/** Label tindakan untuk setiap izin; dipakai halaman "Akses ditolak" dan matriks akses. */
export const PERMISSION_LABEL: Record<Permission, string> = {
  'products.view': 'Melihat data barang & detail stok',
  'products.create': 'Menambah barang baru',
  'products.edit': 'Mengubah data barang',
  'products.delete': 'Menghapus barang',
  'stock.manage': 'Mencatat stok masuk, keluar, dan penyesuaian',
  'sales.record': 'Mencatat penjualan',
  'forecast.view': 'Melihat prediksi stok & rekomendasi pesanan',
  'orders.view': 'Melihat daftar pesanan',
  'orders.create': 'Membuat pesanan ke supplier',
  'orders.approve': 'Menyetujui pesanan',
  'orders.cancel': 'Membatalkan pesanan',
  'orders.receive': 'Menandai pesanan diterima',
  'reports.view': 'Melihat & mengunduh laporan',
  'suppliers.view': 'Melihat manajemen pemasok & riwayat pengiriman',
  'stores.view': 'Melihat persediaan per gerai',
  'impact.view': 'Melihat dashboard dampak bisnis',
  'notifications.view': 'Menerima notifikasi persediaan',
  'users.manage': 'Mengelola akun pengguna',
  'settings.system': 'Mengubah pengaturan sistem',
};

/** Peran yang memiliki izin tertentu, diurutkan sesuai ALL_ROLES. */
export function rolesWithPermission(permission: Permission): Role[] {
  return ALL_ROLES.filter((role) => can(role, permission));
}

export interface RoleMeta {
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  homeHint: string;
  /** Gradien hero dashboard (latar gelap, teks putih). */
  heroGradient: string;
  /** Aksen chip lembut di latar terang. */
  softChip: string;
  /** Kelas titik aksen solid. */
  accentDot: string;
  /** Semboyan singkat peran di hero dashboard. */
  heroTagline: string;
}

export const ROLE_META: Record<Role, RoleMeta> = {
  ADMIN: {
    label: 'Admin Sistem',
    shortLabel: 'Admin',
    description: 'Mengelola akun pengguna, seluruh data barang, dashboard, laporan, dan pengaturan sistem.',
    badgeClass: 'border-primary-100 bg-primary-50 text-primary-700',
    homeHint: 'Pantau seluruh operasional persediaan Carrefour hari ini.',
    heroGradient: 'from-[#1e1a56] via-[#3b32bd] to-[#7d6bf2]',
    softChip: 'border-primary-100 bg-primary-50 text-primary-700',
    accentDot: 'bg-primary',
    heroTagline: 'Pusat kendali operasional & pengguna',
  },
  MANAGER: {
    label: 'Manajer Toko',
    shortLabel: 'Manajer',
    description: 'Melihat dashboard, laporan penjualan, prediksi stok, dan menyetujui rekomendasi pemesanan.',
    badgeClass: 'border-accent-100 bg-accent-50 text-accent-600',
    homeHint: 'Tinjau kondisi stok, penjualan, dan persetujuan pemesanan hari ini.',
    heroGradient: 'from-[#082a5c] via-[#0f4a99] to-[#2f80e0]',
    softChip: 'border-accent-100 bg-accent-50 text-accent-600',
    accentDot: 'bg-accent',
    heroTagline: 'Keputusan cepat untuk toko Anda',
  },
  WAREHOUSE: {
    label: 'Admin Gudang',
    shortLabel: 'Gudang',
    description: 'Menambah barang, mencatat stok masuk dan keluar, memantau kedaluwarsa, dan membaca notifikasi persediaan.',
    badgeClass: 'border-success-line bg-success-soft text-success-700',
    homeHint: 'Catat pergerakan stok dan pantau barang yang perlu perhatian.',
    heroGradient: 'from-[#043528] via-[#0a6249] to-[#1ba374]',
    softChip: 'border-success-line bg-success-soft text-success-700',
    accentDot: 'bg-success',
    heroTagline: 'Gudang tertata, stok terkendali',
  },
  PURCHASING: {
    label: 'Tim Pengadaan',
    shortLabel: 'Pengadaan',
    description: 'Melihat rekomendasi pemesanan, menentukan jumlah pesanan, dan mengelola pesanan ke supplier.',
    badgeClass: 'border-warning-line bg-warning-soft text-warning-700',
    homeHint: 'Tindak lanjuti rekomendasi pemesanan dan pantau pesanan supplier.',
    heroGradient: 'from-[#4a1c08] via-[#8a3c0f] to-[#cf7411]',
    softChip: 'border-warning-line bg-warning-soft text-warning-700',
    accentDot: 'bg-warning',
    heroTagline: 'Pasokan tepat waktu, stok tidak kosong',
  },
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ALL_ROLES as string[]).includes(value);
}

export function roleLabel(role: string): string {
  return ROLE_META[role as Role]?.label ?? role;
}
