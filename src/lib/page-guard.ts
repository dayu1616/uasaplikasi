import 'server-only';
import { redirect } from 'next/navigation';
import { can, type Permission, type Role } from '@/lib/roles';

/**
 * Penjaga halaman berbasis izin. Bila peran tidak berhak, pengguna diarahkan ke
 * halaman "Akses ditolak" yang menjelaskan halaman mana yang diminta dan peran siapa
 * yang berhak, bukan diam-diam dilempar ke dashboard tanpa penjelasan.
 */
export function guardPermission(role: Role | string | null | undefined, permission: Permission, from: string): void {
  if (can(role, permission)) return;
  const params = new URLSearchParams({ dari: from, izin: permission });
  redirect(`/akses-ditolak?${params.toString()}`);
}
