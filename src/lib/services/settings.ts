import 'server-only';
import { prisma } from '@/lib/prisma';
import { getSettings } from '@/lib/settings';
import { daysUntilDate, dayKey, startOfUtcDay, todayUtc } from '@/lib/utils';
import { computeForecast } from '@/lib/services/forecast';
import {
  computeSettingsImpact,
  type SettingsImpact,
  type SettingsImpactProductInput,
} from '@/lib/settings-impact';
import type { AppSettingsDTO } from '@/types/stoqo';

export interface SettingsOverview {
  settings: AppSettingsDTO;
  impact: SettingsImpact;
  /** Data produk (nyata) yang dipakai untuk pratinjau dampak di sisi klien. */
  products: SettingsImpactProductInput[];
  /** Jumlah produk yang punya riwayat penjualan (dasar perhitungan buffer). */
  historyProductCount: number;
}

async function loadForecastProductInputs(): Promise<SettingsImpactProductInput[]> {
  const today = startOfUtcDay(todayUtc());
  const latestSale = await prisma.sale.aggregate({ _max: { date: true } });
  const latestSaleDate = latestSale._max.date ? startOfUtcDay(latestSale._max.date) : null;
  const asOf = latestSaleDate && dayKey(latestSaleDate) < dayKey(today) ? latestSaleDate : today;
  const since = new Date(asOf.getTime() - 59 * 86_400_000);

  const [products, sales] = await Promise.all([
    prisma.product.findMany({
      include: { category: true, supplier: true, inventory: true },
      orderBy: { name: 'asc' },
    }),
    prisma.sale.groupBy({
      by: ['productId', 'date'],
      where: { date: { gte: since, lte: asOf } },
      _sum: { quantity: true },
    }),
  ]);

  const historyByProduct = new Map<string, Map<string, number>>();
  for (const row of sales) {
    const key = dayKey(row.date);
    let map = historyByProduct.get(row.productId);
    if (!map) {
      map = new Map<string, number>();
      historyByProduct.set(row.productId, map);
    }
    map.set(key, row._sum.quantity ?? 0);
  }

  return products.map((product) => {
    const history = historyByProduct.get(product.id) ?? new Map<string, number>();
    const inventory = product.inventory;
    // Hitung dengan mesin prediksi yang sama persis (buffer 0 untuk mendapat nilai dasar).
    const baseForecast = computeForecast({
      productId: product.id,
      name: product.name,
      sku: product.sku,
      categoryName: product.category.name,
      unit: product.unit,
      price: product.price,
      supplierId: product.supplierId,
      supplierName: product.supplier.name,
      leadTimeDays: product.supplier.leadTimeDays,
      currentStock: inventory?.quantity ?? 0,
      minStock: inventory?.minStock ?? 0,
      maxStock: inventory?.maxStock ?? 0,
      expiryDate: inventory?.expiryDate ? dayKey(inventory.expiryDate) : null,
      history,
      safetyStockBufferPercent: 0,
      today: asOf,
    });
    const hasHistory = baseForecast.safetyStock > 0 || baseForecast.predicted30 > 0;

    return {
      id: product.id,
      name: product.name,
      sku: product.sku,
      unit: product.unit,
      quantity: inventory?.quantity ?? 0,
      minStock: inventory?.minStock ?? 0,
      expiryDate: inventory?.expiryDate ? dayKey(inventory.expiryDate) : null,
      daysToExpiry: inventory?.expiryDate ? daysUntilDate(inventory.expiryDate, today) : null,
      rawSafety: baseForecast.rawSafety,
      predicted30: baseForecast.predicted30,
      rawDemand30: baseForecast.rawDemand30,
      hasHistory,
    };
  });
}

/** Data awal halaman Pengaturan: pengaturan tersimpan + produk yang terdampak (tanpa perubahan). */
export async function getSettingsOverview(): Promise<SettingsOverview> {
  const [settings, products] = await Promise.all([getSettings(), loadForecastProductInputs()]);
  const impact = computeSettingsImpact(products, settings, settings);
  return {
    settings,
    impact,
    products,
    historyProductCount: products.filter((p) => p.hasHistory).length,
  };
}

/** Dampak pengaturan tersimpan yang baru disimpan terhadap data produk terkini. */
export async function previewSettingsImpact(
  candidate: AppSettingsDTO
): Promise<{ settings: AppSettingsDTO; impact: SettingsImpact; historyProductCount: number }> {
  const settings = await getSettings();
  const products = await loadForecastProductInputs();
  return {
    settings,
    impact: computeSettingsImpact(products, settings, candidate),
    historyProductCount: products.filter((p) => p.hasHistory).length,
  };
}
