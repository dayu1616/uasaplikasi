/**
 * Perhitungan pratinjau pengaturan sistem (dipakai halaman Pengaturan).
 * Fungsi di sini murni (tanpa akses database) agar bisa dihitung di server
 * maupun di klien dari data produk yang sebenarnya.
 */

export const EXPIRY_PRESET_DAYS = [7, 14, 30, 60] as const;
export const BUFFER_PRESET_PERCENT = [1, 5, 10] as const;

export interface ExpiryAffectedProduct {
  id: string;
  name: string;
  sku: string;
  unit: string;
  quantity: number;
  expiryDate: string;
  daysToExpiry: number;
}

export interface BufferAffectedProduct {
  id: string;
  name: string;
  sku: string;
  unit: string;
  currentStock: number;
  predicted30: number;
  rawSafety: number;
  safetyBefore: number;
  safetyAfter: number;
  recommendedBefore: number;
  recommendedAfter: number;
}

export interface SettingsImpact {
  /** Produk yang mulai / berhenti masuk peringatan kedaluwarsa karena perubahan batas. */
  expiryNewlyWarned: ExpiryAffectedProduct[];
  expiryNoLongerWarned: ExpiryAffectedProduct[];
  /** Jumlah produk yang berstatus "mendekati kedaluwarsa" pada batas sebelum / sesudah. */
  expiryBeforeCount: number;
  expiryAfterCount: number;
  /** Produk dengan riwayat penjualan yang stok pengaman / rekomendasinya berubah karena buffer. */
  bufferChanged: BufferAffectedProduct[];
  /** Total tambahan stok pengaman dan rekomendasi dari perubahan buffer. */
  safetyDeltaTotal: number;
  recommendedDeltaTotal: number;
}

export interface SettingsImpactProductInput {
  id: string;
  name: string;
  sku: string;
  unit: string;
  quantity: number;
  minStock: number;
  expiryDate: string | null;
  daysToExpiry: number | null;
  /** Nilai dasar sebelum buffer: 1,65 x simpangan baku x akar(waktu kirim), belum dibulatkan. */
  rawSafety: number;
  /** Kebutuhan 30 hari yang sudah dihitung dari proyeksi penjualan (dibulatkan, untuk tampilan). */
  predicted30: number;
  /** Kebutuhan 30 hari sebelum dibulatkan, agar rekomendasi sama persis dengan mesin prediksi. */
  rawDemand30: number;
  hasHistory: boolean;
}

/** Stok pengaman dengan rumus yang sama seperti mesin prediksi: ceil(rawSafety x (1 + buffer)). */
export function safetyStockForBuffer(rawSafety: number, bufferPercent: number): number {
  return Math.max(2, Math.ceil(rawSafety * (1 + bufferPercent / 100)));
}

/** Sama seperti peringatan otomatis: hanya barang bersisa stok yang diberi peringatan kedaluwarsa. */
function countExpiring(products: SettingsImpactProductInput[], warningDays: number): number {
  return products.filter(
    (p) => p.quantity > 0 && p.daysToExpiry !== null && p.daysToExpiry >= 0 && p.daysToExpiry <= warningDays
  ).length;
}

/**
 * Membandingkan pengaturan sebelum dan sesudah diubah terhadap data produk nyata.
 * `before` adalah nilai yang tersimpan di database; `after` adalah nilai yang sedang diisi.
 */
export function computeSettingsImpact(
  products: SettingsImpactProductInput[],
  before: { expiryWarningDays: number; safetyStockBufferPercent: number },
  after: { expiryWarningDays: number; safetyStockBufferPercent: number }
): SettingsImpact {
  const toExpiring = (p: SettingsImpactProductInput): ExpiryAffectedProduct | null => {
    if (p.daysToExpiry === null || p.expiryDate === null) return null;
    return {
      id: p.id,
      name: p.name,
      sku: p.sku,
      unit: p.unit,
      quantity: p.quantity,
      expiryDate: p.expiryDate,
      daysToExpiry: p.daysToExpiry,
    };
  };

  const expiryNewlyWarned = products
    .filter(
      (p) =>
        p.quantity > 0 &&
        p.daysToExpiry !== null &&
        p.daysToExpiry >= 0 &&
        p.daysToExpiry > before.expiryWarningDays &&
        p.daysToExpiry <= after.expiryWarningDays
    )
    .map(toExpiring)
    .filter((p): p is ExpiryAffectedProduct => p !== null)
    .sort((a, b) => a.daysToExpiry - b.daysToExpiry || a.name.localeCompare(b.name, 'id'));

  const expiryNoLongerWarned = products
    .filter(
      (p) =>
        p.quantity > 0 &&
        p.daysToExpiry !== null &&
        p.daysToExpiry >= 0 &&
        p.daysToExpiry <= before.expiryWarningDays &&
        p.daysToExpiry > after.expiryWarningDays
    )
    .map(toExpiring)
    .filter((p): p is ExpiryAffectedProduct => p !== null)
    .sort((a, b) => a.daysToExpiry - b.daysToExpiry || a.name.localeCompare(b.name, 'id'));

  const bufferChanged: BufferAffectedProduct[] = [];
  if (before.safetyStockBufferPercent !== after.safetyStockBufferPercent) {
    for (const product of products) {
      if (!product.hasHistory) continue;
      const safetyBefore = safetyStockForBuffer(product.rawSafety, before.safetyStockBufferPercent);
      const safetyAfter = safetyStockForBuffer(product.rawSafety, after.safetyStockBufferPercent);
      const safetyNeed = (safety: number) =>
        Math.max(
          Math.max(0, Math.ceil(product.rawDemand30 + safety - product.quantity)),
          Math.max(0, product.minStock - product.quantity)
        );
      const recommendedBefore = safetyNeed(safetyBefore);
      const recommendedAfter = safetyNeed(safetyAfter);
      if (safetyBefore === safetyAfter && recommendedBefore === recommendedAfter) continue;
      bufferChanged.push({
        id: product.id,
        name: product.name,
        sku: product.sku,
        unit: product.unit,
        currentStock: product.quantity,
        predicted30: product.predicted30,
        rawSafety: product.rawSafety,
        safetyBefore,
        safetyAfter,
        recommendedBefore,
        recommendedAfter,
      });
    }
    bufferChanged.sort(
      (a, b) =>
        Math.abs(b.safetyAfter - b.safetyBefore) - Math.abs(a.safetyAfter - a.safetyBefore) ||
        a.name.localeCompare(b.name, 'id')
    );
  }

  const safetyDeltaTotal = bufferChanged.reduce((sum, item) => sum + (item.safetyAfter - item.safetyBefore), 0);
  const recommendedDeltaTotal = bufferChanged.reduce(
    (sum, item) => sum + (item.recommendedAfter - item.recommendedBefore),
    0
  );

  return {
    expiryNewlyWarned,
    expiryNoLongerWarned,
    expiryBeforeCount: countExpiring(products, before.expiryWarningDays),
    expiryAfterCount: countExpiring(products, after.expiryWarningDays),
    bufferChanged,
    safetyDeltaTotal,
    recommendedDeltaTotal,
  };
}

/** Contoh sederhana pengaruh buffer terhadap stok pengaman untuk angka dasar yang mudah dibaca. */
export function bufferExampleFor(percent: number, base = 100): { base: number; extra: number; total: number } {
  const extra = Math.round(base * (percent / 100));
  return { base, extra, total: base + extra };
}
