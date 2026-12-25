import 'server-only';
import { prisma } from '@/lib/prisma';
import { getSettings } from '@/lib/settings';
import { serializeProduct } from '@/lib/services/products';
import { addDays, formatCurrency, formatDateOnly, formatDecimal, formatNumber, startOfUtcDay, todayUtc } from '@/lib/utils';
import type { ImpactDataDTO, ImpactStockoutProductDTO } from '@/types/stoqo';

/** Asumsi yang dipakai untuk estimasi dampak. Ditampilkan apa adanya di halaman Dampak Bisnis. */
export const IMPACT_ASSUMPTIONS = {
  targetWasteReductionPercent: 30,
  manualMinutesPerTransaction: 3,
  stoqoMinutesPerTransaction: 1,
  weeklyReportHoursManual: 6,
  weeklyReportHoursStoqo: 1.5,
  weeksPerMonth: 4.33,
  laborHourlyRate: 35_000,
  lostSalesPerStockout: 250_000,
} as const;

const PERIOD_DAYS = 30;

/**
 * Metrik dampak bisnis Stoqo.
 *
 * - Kejadian stok habis: dihitung dari tabel StockoutEvent (30 hari terakhir vs 30 hari sebelumnya).
 * - Barang terbuang: nilai barang kedaluwarsa & mendekati kedaluwarsa saat ini, ditambah target penurunan.
 * - Efisiensi waktu & penghematan biaya: dihitung dari jumlah transaksi nyata di database contoh
 *   dikalikan asumsi waktu/upah yang ditampilkan terbuka di halaman.
 */
export async function getImpactData(): Promise<ImpactDataDTO> {
  const today = startOfUtcDay(todayUtc());
  const currentStart = addDays(today, -(PERIOD_DAYS - 1));
  const currentEnd = addDays(today, 1);
  const previousStart = addDays(currentStart, -PERIOD_DAYS);
  const now = new Date();

  const [settings, productsRaw, events, transactions30] = await Promise.all([
    getSettings(),
    prisma.product.findMany({
      include: { category: true, supplier: true, inventory: true },
      orderBy: { name: 'asc' },
    }),
    prisma.stockoutEvent.findMany({
      where: { occurredAt: { gte: previousStart, lt: currentEnd } },
      include: { product: { select: { id: true, name: true, sku: true, unit: true } } },
    }),
    prisma.stockTransaction.count({ where: { createdAt: { gte: currentStart, lte: now } } }),
  ]);

  /* --------------------------- Kejadian stok habis --------------------------- */
  const currentEvents = events.filter((event) => event.occurredAt >= currentStart && event.occurredAt < currentEnd);
  const previousEvents = events.filter((event) => event.occurredAt >= previousStart && event.occurredAt < currentStart);

  const stockoutByProduct = new Map<string, ImpactStockoutProductDTO>();
  const ensure = (product: { id: string; name: string; sku: string; unit: string }) => {
    let entry = stockoutByProduct.get(product.id);
    if (!entry) {
      entry = { name: product.name, sku: product.sku, unit: product.unit, current: 0, previous: 0 };
      stockoutByProduct.set(product.id, entry);
    }
    return entry;
  };
  for (const event of currentEvents) ensure(event.product).current += 1;
  for (const event of previousEvents) ensure(event.product).previous += 1;

  const topStockoutProducts = Array.from(stockoutByProduct.values())
    .sort((a, b) => b.previous - a.previous || b.current - a.current || a.name.localeCompare(b.name, 'id'))
    .slice(0, 4);

  const stockoutCurrent = currentEvents.length;
  const stockoutPrevious = previousEvents.length;
  const stockoutChangePercent =
    stockoutPrevious > 0 ? Math.round(((stockoutCurrent - stockoutPrevious) / stockoutPrevious) * 1000) / 10 : null;
  const avoided = Math.max(0, stockoutPrevious - stockoutCurrent);

  /* ------------------------------ Barang terbuang ---------------------------- */
  const products = productsRaw.map((product) => serializeProduct(product, settings, today));
  const expired = products.filter((product) => product.expiryState === 'EXPIRED' && product.quantity > 0);
  const nearExpiry = products.filter((product) => product.expiryState === 'SOON');

  const expiredUnits = expired.reduce((sum, product) => sum + product.quantity, 0);
  const expiredValue = expired.reduce((sum, product) => sum + product.stockValue, 0);
  const nearExpiryUnits = nearExpiry.reduce((sum, product) => sum + product.quantity, 0);
  const nearExpiryValue = nearExpiry.reduce((sum, product) => sum + product.stockValue, 0);
  const riskUnits = expiredUnits + nearExpiryUnits;
  const riskValue = expiredValue + nearExpiryValue;

  const targetReductionPercent = IMPACT_ASSUMPTIONS.targetWasteReductionPercent;
  const targetReductionUnits = Math.round((riskUnits * targetReductionPercent) / 100);
  const targetSavingValue = Math.round((riskValue * targetReductionPercent) / 100);

  /* ----------------------------- Efisiensi waktu ----------------------------- */
  const productsCount = products.length;
  const manualMinutes = transactions30 * IMPACT_ASSUMPTIONS.manualMinutesPerTransaction;
  const stoqoMinutes = transactions30 * IMPACT_ASSUMPTIONS.stoqoMinutesPerTransaction;
  const manualHoursPerMonth =
    manualMinutes / 60 + IMPACT_ASSUMPTIONS.weeklyReportHoursManual * IMPACT_ASSUMPTIONS.weeksPerMonth;
  const stoqoHoursPerMonth =
    stoqoMinutes / 60 + IMPACT_ASSUMPTIONS.weeklyReportHoursStoqo * IMPACT_ASSUMPTIONS.weeksPerMonth;
  const hoursSavedPerMonth = Math.max(0, manualHoursPerMonth - stoqoHoursPerMonth);
  const efficiencyPercent = manualHoursPerMonth > 0 ? (hoursSavedPerMonth / manualHoursPerMonth) * 100 : 0;

  /* ---------------------------- Potensi penghematan -------------------------- */
  const wasteSaving = targetSavingValue;
  const laborSaving = Math.round(hoursSavedPerMonth * IMPACT_ASSUMPTIONS.laborHourlyRate);
  const stockoutSaving = avoided * IMPACT_ASSUMPTIONS.lostSalesPerStockout;
  const totalMonthlySaving = wasteSaving + laborSaving + stockoutSaving;

  const shortDate = (date: Date) => formatDateOnly(date, { day: 'numeric', month: 'short' });

  return {
    generatedAt: new Date().toISOString(),
    currentPeriodLabel: `${shortDate(currentStart)} – ${formatDateOnly(today, { day: 'numeric', month: 'short', year: 'numeric' })}`,
    previousPeriodLabel: `${shortDate(previousStart)} – ${shortDate(addDays(currentStart, -1))}`,
    stockout: {
      current: stockoutCurrent,
      previous: stockoutPrevious,
      changePercent: stockoutChangePercent,
      avoided,
      topProducts: topStockoutProducts,
    },
    waste: {
      expiredUnits,
      expiredValue,
      nearExpiryUnits,
      nearExpiryValue,
      riskUnits,
      riskValue,
      targetReductionPercent,
      targetReductionUnits,
      targetSavingValue,
    },
    efficiency: {
      transactions30,
      productsCount,
      manualMinutesPerTransaction: IMPACT_ASSUMPTIONS.manualMinutesPerTransaction,
      stoqoMinutesPerTransaction: IMPACT_ASSUMPTIONS.stoqoMinutesPerTransaction,
      weeklyReportHoursManual: IMPACT_ASSUMPTIONS.weeklyReportHoursManual,
      weeklyReportHoursStoqo: IMPACT_ASSUMPTIONS.weeklyReportHoursStoqo,
      weeksPerMonth: IMPACT_ASSUMPTIONS.weeksPerMonth,
      manualHoursPerMonth,
      stoqoHoursPerMonth,
      hoursSavedPerMonth,
      efficiencyPercent,
    },
    cost: {
      wasteSaving,
      laborSaving,
      stockoutSaving,
      laborHourlyRate: IMPACT_ASSUMPTIONS.laborHourlyRate,
      lostSalesPerStockout: IMPACT_ASSUMPTIONS.lostSalesPerStockout,
      totalMonthlySaving,
      totalAnnualSaving: totalMonthlySaving * 12,
    },
    assumptions: [
      {
        label: 'Periode perbandingan stok habis',
        value: '30 hari terakhir vs 30 hari sebelumnya',
        note: 'Dihitung dari riwayat kejadian stok habis (StockoutEvent) di database contoh.',
      },
      {
        label: 'Jumlah transaksi stok 30 hari',
        value: `${formatNumber(transactions30)} transaksi`,
        note: 'Terukur dari riwayat transaksi stok di database contoh.',
      },
      {
        label: 'Barang berisiko terbuang',
        value: `${formatNumber(riskUnits)} unit · ${formatCurrency(riskValue, true)}`,
        note: 'Stok yang sudah kedaluwarsa atau mendekati kedaluwarsa (harga jual × jumlah stok).',
      },
      {
        label: 'Target penurunan barang terbuang',
        value: `${targetReductionPercent}%`,
        note: 'Target internal, bukan hasil yang sudah terukur.',
      },
      {
        label: 'Waktu pencatatan per transaksi',
        value: `${IMPACT_ASSUMPTIONS.manualMinutesPerTransaction} menit manual → ${IMPACT_ASSUMPTIONS.stoqoMinutesPerTransaction} menit dengan Stoqo`,
        note: 'Asumsi simulasi; semakin banyak transaksi, semakin besar penghematan waktu.',
      },
      {
        label: 'Rekap laporan stok mingguan',
        value: `${formatDecimal(IMPACT_ASSUMPTIONS.weeklyReportHoursManual, 1)} jam → ${formatDecimal(IMPACT_ASSUMPTIONS.weeklyReportHoursStoqo, 1)} jam per minggu`,
        note: `Asumsi simulasi; setara ${formatDecimal(IMPACT_ASSUMPTIONS.weeksPerMonth, 2)} minggu per bulan.`,
      },
      {
        label: 'Upah tenaga kerja',
        value: `${formatCurrency(IMPACT_ASSUMPTIONS.laborHourlyRate, true)}/jam`,
        note: 'Asumsi biaya tenaga kerja untuk mengubah jam hemat menjadi rupiah.',
      },
      {
        label: 'Nilai penjualan per kejadian stok habis',
        value: formatCurrency(IMPACT_ASSUMPTIONS.lostSalesPerStockout, true),
        note: 'Asumsi simulasi potensi penjualan yang hilang saat rak kosong.',
      },
    ],
  };
}
