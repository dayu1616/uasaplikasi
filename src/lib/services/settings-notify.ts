import 'server-only';
import { prisma } from '@/lib/prisma';
import { getSettings, saveSettings } from '@/lib/settings';
import { syncInventoryAlerts } from '@/lib/services/alerts';
import { daysUntilDate, todayUtc } from '@/lib/utils';
import type { AppSettingsDTO } from '@/types/stoqo';

export interface ExpiryNotificationSummary {
  /** Jumlah produk yang sebelumnya belum diperingatkan lalu menjadi "mendekati kedaluwarsa". */
  newlyWarned: number;
  /** Jumlah produk yang sebelumnya diperingatkan lalu tidak lagi masuk rentang. */
  reduced: number;
  /** Jumlah pengguna yang menerima notifikasi baru. */
  recipients: number;
}

/**
 * Setelah batas peringatan kedaluwarsa diubah, sinkronkan peringatan otomatis:
 * produk yang baru masuk rentang mendapat notifikasi "mendekati kedaluwarsa",
 * sedangkan notifikasi produk yang keluar dari rentang ditandai terbaca.
 */
export async function countExpiryThresholdEffect(before: number, after: number): Promise<ExpiryNotificationSummary> {
  const summary: ExpiryNotificationSummary = { newlyWarned: 0, reduced: 0, recipients: 0 };
  if (before === after) return summary;

  const [products, users] = await Promise.all([
    prisma.product.findMany({ include: { inventory: true }, orderBy: { name: 'asc' } }),
    prisma.user.findMany({ select: { id: true } }),
  ]);
  summary.recipients = users.length;

  const today = todayUtc();
  for (const product of products) {
    const inventory = product.inventory;
    if (!inventory?.expiryDate || inventory.quantity <= 0) continue;
    const days = daysUntilDate(inventory.expiryDate, today);
    if (days === null || days < 0) continue;
    const isWarnedNow = days <= after;
    const wasWarnedBefore = days <= before;
    if (isWarnedNow && !wasWarnedBefore) summary.newlyWarned += 1;
    else if (wasWarnedBefore && !isWarnedNow) summary.reduced += 1;
  }
  return summary;
}

/**
 * Simpan pengaturan lalu sinkronkan notifikasi peringatan otomatis agar produk
 * yang terdampak langsung muncul di halaman Notifikasi.
 * Dipakai oleh route PUT /api/settings.
 */
export async function saveSettingsWithAlerts(
  next: AppSettingsDTO
): Promise<{ before: AppSettingsDTO; settings: AppSettingsDTO; expiry: ExpiryNotificationSummary }> {
  const before = await getSettings();
  const settings = await saveSettings(next);
  const expiry = await countExpiryThresholdEffect(before.expiryWarningDays, settings.expiryWarningDays);
  if (before.expiryWarningDays !== settings.expiryWarningDays) {
    await syncInventoryAlerts();
  }
  return { before, settings, expiry };
}
