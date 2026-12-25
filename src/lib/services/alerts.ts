import 'server-only';
import type { NotificationSeverity, NotificationType, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getSettings } from '@/lib/settings';
import {
  formatDateOnly,
  formatNumber,
  getStockState,
  todayUtc,
} from '@/lib/utils';

const AUTO_ALERT_TYPES: NotificationType[] = [
  'LOW_STOCK',
  'OUT_OF_STOCK',
  'OVERSTOCK',
  'EXPIRING_SOON',
  'EXPIRED',
];

interface NotifyInput {
  type: NotificationType;
  severity: NotificationSeverity;
  title: string;
  message: string;
  link?: string | null;
  productId?: string | null;
  orderId?: string | null;
  /** Kunci dasar; otomatis ditambah id pengguna agar unik per penerima. */
  dedupeBase: string;
}

/** Membuat notifikasi untuk seluruh pengguna (atau daftar pengguna tertentu). */
export async function notifyUsers(input: NotifyInput, userIds?: string[]): Promise<number> {
  let recipients = userIds;
  if (!recipients) {
    const users = await prisma.user.findMany({ select: { id: true } });
    recipients = users.map((user) => user.id);
  }
  if (recipients.length === 0) return 0;

  const result = await prisma.notification.createMany({
    data: recipients.map((userId) => ({
      userId,
      type: input.type,
      severity: input.severity,
      title: input.title,
      message: input.message,
      link: input.link ?? null,
      productId: input.productId ?? null,
      orderId: input.orderId ?? null,
      dedupeKey: `${input.dedupeBase}:${userId}`,
    })),
    skipDuplicates: true,
  });
  return result.count;
}

/**
 * Sinkronisasi peringatan otomatis dari kondisi persediaan terkini:
 * stok habis, hampir habis, menumpuk, mendekati kedaluwarsa, dan kedaluwarsa.
 *
 * Kunci dedupe berbasis kondisi (`TIPE:produk:pengguna`), bukan tanggal, sehingga
 * membuka aplikasi di hari berikutnya tidak menggandakan peringatan yang sama.
 * Peringatan yang kondisinya sudah teratasi ditandai terbaca dan kuncinya dilepas
 * (akhiran `:r:<id>`) agar bisa muncul lagi sebagai peringatan baru bila kondisi berulang.
 */
export async function syncInventoryAlerts(): Promise<void> {
  const [settings, products, users] = await Promise.all([
    getSettings(),
    prisma.product.findMany({
      include: { category: true, inventory: true },
      orderBy: { name: 'asc' },
    }),
    prisma.user.findMany({ select: { id: true } }),
  ]);
  if (users.length === 0) return;

  const today = todayUtc();
  const now = new Date();
  const candidates: Prisma.NotificationCreateManyInput[] = [];
  const activeConditions = new Set<string>();

  for (const product of products) {
    const inventory = product.inventory;
    if (!inventory) continue;
    const state = getStockState({
      quantity: inventory.quantity,
      minStock: inventory.minStock,
      maxStock: inventory.maxStock,
      expiryDate: inventory.expiryDate,
      warningDays: settings.expiryWarningDays,
      today,
    });
    const expiryText = inventory.expiryDate ? formatDateOnly(inventory.expiryDate, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    const productLink = `/barang?produk=${product.id}`;

    const add = (
      type: NotificationType,
      severity: NotificationSeverity,
      title: string,
      message: string,
      link: string = productLink
    ) => {
      const condition = `${type}:${product.id}`;
      activeConditions.add(condition);
      for (const user of users) {
        candidates.push({
          userId: user.id,
          type,
          severity,
          title,
          message,
          link,
          productId: product.id,
          dedupeKey: `${condition}:${user.id}`,
        });
      }
    };

    if (inventory.quantity <= 0) {
      add(
        'OUT_OF_STOCK',
        'CRITICAL',
        `Stok ${product.name} habis`,
        `Stok ${product.name} (${product.sku}) saat ini 0 ${product.unit}. Segera buat pesanan atau catat barang masuk.`
      );
      continue;
    }

    if (state.expiryState === 'EXPIRED') {
      add(
        'EXPIRED',
        'CRITICAL',
        `${product.name} sudah kedaluwarsa`,
        `Tanggal kedaluwarsa ${expiryText} sudah terlewati. Tarik barang dari rak, lalu catat sebagai barang keluar.`
      );
    } else if (state.expiryState === 'SOON') {
      add(
        'EXPIRING_SOON',
        'WARNING',
        `${product.name} mendekati kedaluwarsa`,
        `Barang kedaluwarsa pada ${expiryText} (${state.daysToExpiry === 0 ? 'hari ini' : `${state.daysToExpiry} hari lagi`}). Sisa stok ${formatNumber(inventory.quantity)} ${product.unit}.`
      );
    }

    if (state.status === 'HAMPIR_HABIS') {
      add(
        'LOW_STOCK',
        'WARNING',
        `Stok ${product.name} hampir habis`,
        `Tersisa ${formatNumber(inventory.quantity)} ${product.unit} dari batas minimum ${formatNumber(inventory.minStock)} ${product.unit}. Segera siapkan pemesanan.`,
        `/pemesanan?produk=${product.id}`
      );
    }

    if (state.status === 'MENUMPUK') {
      add(
        'OVERSTOCK',
        'WARNING',
        `Stok ${product.name} menumpuk`,
        `Stok mencapai ${formatNumber(inventory.quantity)} ${product.unit}, batas maksimum gudang ${formatNumber(inventory.maxStock)} ${product.unit}. Pertimbangkan promosi atau tunda pembelian.`
      );
    }
  }

  if (candidates.length > 0) {
    await prisma.notification.createMany({ data: candidates, skipDuplicates: true });
  }

  // Rapikan peringatan otomatis yang sudah tidak relevan:
  // - kondisi sudah teratasi → tandai terbaca dan lepas kunci dedupe-nya;
  // - duplikat lama untuk kondisi yang masih aktif → sisakan yang terbaru saja.
  const autoRows = await prisma.notification.findMany({
    where: { type: { in: AUTO_ALERT_TYPES }, productId: { not: null } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { id: true, userId: true, type: true, productId: true, dedupeKey: true, readAt: true },
  });
  const updates: { id: string; data: Prisma.NotificationUpdateManyMutationInput }[] = [];
  const keptActive = new Set<string>();
  for (const row of autoRows) {
    if (!row.productId) continue;
    if (row.dedupeKey.endsWith(`:r:${row.id}`)) continue; // kunci sudah dilepas sebelumnya
    const condition = `${row.type}:${row.productId}`;
    const releaseKey = { dedupeKey: `${row.dedupeKey}:r:${row.id}` };
    if (!activeConditions.has(condition)) {
      updates.push({ id: row.id, data: { readAt: row.readAt ?? now, ...releaseKey } });
      continue;
    }
    if (row.readAt === null) {
      const recipientKey = `${condition}:${row.userId}`;
      if (keptActive.has(recipientKey)) {
        updates.push({ id: row.id, data: { readAt: now, ...releaseKey } });
      } else {
        keptActive.add(recipientKey);
      }
    }
  }
  if (updates.length > 0) {
    await prisma.$transaction(updates.map((row) => prisma.notification.update({ where: { id: row.id }, data: row.data })));
  }
}
