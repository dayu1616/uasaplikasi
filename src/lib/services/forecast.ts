import 'server-only';
import { prisma } from '@/lib/prisma';
import { getSettings } from '@/lib/settings';
import { orderStatusLabel } from '@/lib/orders';
import {
  addDays,
  clamp,
  dayKey,
  formatDayLabel,
  formatDecimal,
  formatSignedNumber,
  startOfUtcDay,
  todayUtc,
} from '@/lib/utils';
import type {
  ForecastChartPoint,
  ForecastFactor,
  ForecastPayload,
  ForecastResultDTO,
  ForecastSummaryDTO,
  ForecastUrgency,
  RecommendationDTO,
} from '@/types/stoqo';

const URGENCY_ORDER: Record<ForecastUrgency, number> = { KRITIS: 0, TINGGI: 1, SEDANG: 2, AMAN: 3 };
const URGENCY_LABEL: Record<ForecastUrgency, string> = {
  KRITIS: 'Kritis',
  TINGGI: 'Tinggi',
  SEDANG: 'Sedang',
  AMAN: 'Aman',
};
const SERVICE_Z = 1.65; // tingkat layanan 95%
const HISTORY_DAYS = 60;
const CHART_HORIZON_DAYS = 30;
const CHART_HISTORY_DAYS = 30;

interface ProductForecastInput {
  productId: string;
  name: string;
  sku: string;
  categoryName: string;
  unit: string;
  price: number;
  supplierId: string;
  supplierName: string;
  leadTimeDays: number;
  currentStock: number;
  minStock: number;
  maxStock: number;
  expiryDate: string | null;
  history: Map<string, number>;
  safetyStockBufferPercent: number;
  today: Date;
}

/**
 * Mesin prediksi statistik Stoqo.
 *
 * Bukan model AI generatif: perhitungan deterministik dari riwayat penjualan.
 * 1. Rata-rata penjualan harian = 65% rata-rata 30 hari + 35% rata-rata 7 hari.
 * 2. Tren 7 hari dibanding 7 hari sebelumnya, dibatasi agar tidak berlebihan.
 * 3. Faktor hari dalam minggu dari 56 hari terakhir (dinormalisasi).
 * 4. Proyeksi harian = dasar x tren x faktor hari.
 * 5. Stok pengaman = 1,65 x simpangan baku x akar(waktu kirim), ditambah buffer.
 * 6. Rekomendasi = kebutuhan 30 hari + stok pengaman - stok saat ini.
 */
export function computeForecast(input: ProductForecastInput): ForecastResultDTO {
  const {
    productId,
    name,
    sku,
    categoryName,
    unit,
    price,
    supplierId,
    supplierName,
    leadTimeDays,
    currentStock,
    minStock,
    maxStock,
    expiryDate,
    history,
    safetyStockBufferPercent,
    today,
  } = input;

  const leadTime = Math.max(1, Math.round(leadTimeDays || 3));
  const days: { key: string; date: Date; qty: number }[] = [];
  for (let i = HISTORY_DAYS - 1; i >= 0; i -= 1) {
    const date = addDays(today, -i);
    const key = dayKey(date);
    days.push({ key, date, qty: history.get(key) ?? 0 });
  }

  const recent30 = days.slice(-30);
  const recent7 = days.slice(-7);
  const previous7 = days.slice(-14, -7);
  const recent56 = days.slice(-56);

  const mean = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0);

  const avg30 = mean(recent30.map((d) => d.qty));
  const avg7 = mean(recent7.map((d) => d.qty));
  const prev7 = mean(previous7.map((d) => d.qty));
  const hasHistory = recent30.some((d) => d.qty > 0);

  const baseline = hasHistory ? 0.65 * avg30 + 0.35 * avg7 : 0;
  const trendRatio = prev7 > 0 ? avg7 / prev7 - 1 : avg7 > 0 ? 0.3 : 0;
  const trendPercent = clamp(trendRatio * 100, -100, 100);
  // Tren harian yang dipakai untuk proyeksi, dibatasi ±0,6% per hari (maksimal sekitar ±18% dalam 30 hari).
  const dailyTrend = hasHistory ? clamp(trendRatio / 30, -0.006, 0.006) : 0;

  // Faktor musiman per hari dalam seminggu.
  const dowSums = new Array<number>(7).fill(0);
  const dowCounts = new Array<number>(7).fill(0);
  for (const day of recent56) {
    const dow = day.date.getUTCDay();
    dowSums[dow] += day.qty;
    dowCounts[dow] += 1;
  }
  const seasonalAvg = mean(recent56.map((d) => d.qty));
  const rawFactors = dowSums.map((sum, index) => {
    const count = dowCounts[index];
    if (!count || seasonalAvg <= 0) return 1;
    return clamp(sum / count / seasonalAvg, 0.75, 1.25);
  });
  const factorMean = mean(rawFactors) || 1;
  const dowFactors = rawFactors.map((factor) => factor / factorMean);

  const projectedDaily = (offset: number): number => {
    if (!hasHistory) return 0;
    const date = addDays(today, offset);
    const dow = date.getUTCDay();
    return Math.max(0, baseline * (1 + dailyTrend * offset) * dowFactors[dow]);
  };

  // Simpangan baku penjualan harian 30 hari.
  const variance30 = mean(recent30.map((d) => (d.qty - avg30) ** 2));
  const stdDev = Math.sqrt(variance30);

  // Stok pengaman: z x sigma x akar(waktu kirim), lalu ditambah buffer sistem.
  const rawSafety = hasHistory ? SERVICE_Z * stdDev * Math.sqrt(leadTime) : 0;
  const bufferedSafety = rawSafety * (1 + safetyStockBufferPercent / 100);
  const safetyStock = hasHistory ? Math.max(2, Math.ceil(bufferedSafety)) : 0;

  const reorderPoint = hasHistory ? Math.ceil(baseline * leadTime + safetyStock) : 0;

  let need7Raw = 0;
  let need14Raw = 0;
  let need30Raw = 0;
  for (let d = 1; d <= 30; d += 1) {
    const demand = projectedDaily(d);
    need30Raw += demand;
    if (d <= 7) need7Raw += demand;
    if (d <= 14) need14Raw += demand;
  }
  const predicted7 = Math.round(need7Raw);
  const predicted14 = Math.round(need14Raw);
  const predicted30 = Math.round(need30Raw);

  const stockCoverNeed = Math.max(0, Math.ceil(need30Raw + safetyStock - currentStock));
  const minimumNeed = Math.max(0, minStock - currentStock);
  const recommendedQty = currentStock <= 0 && !hasHistory ? Math.max(minimumNeed, 1) : Math.max(stockCoverNeed, minimumNeed);

  // Hari menuju stok habis berdasarkan akumulasi proyeksi harian.
  let daysToStockout: number | null = null;
  if (currentStock <= 0) {
    daysToStockout = 0;
  } else if (hasHistory && baseline > 0) {
    let cumulative = 0;
    for (let d = 1; d <= 180; d += 1) {
      cumulative += projectedDaily(d);
      if (cumulative >= currentStock) {
        daysToStockout = d;
        break;
      }
    }
  }
  const stockoutDate = daysToStockout !== null ? dayKey(addDays(today, daysToStockout)) : null;

  let urgency: ForecastUrgency = 'AMAN';
  if (currentStock <= 0 || (daysToStockout !== null && daysToStockout <= leadTime)) {
    urgency = 'KRITIS';
  } else if (recommendedQty > 0 && daysToStockout !== null && daysToStockout <= leadTime * 2 + 2) {
    urgency = 'TINGGI';
  } else if (recommendedQty > 0) {
    urgency = 'SEDANG';
  }

  const overstock = recommendedQty === 0 && hasHistory && (
    (maxStock > 0 && currentStock >= maxStock) || currentStock > Math.max(need30Raw * 1.6, minStock * 4)
  );

  // Keyakinan: makin kecil variasi dan makin lengkap hari yang ada penjualan, makin tinggi.
  const activeDays = recent30.filter((d) => d.qty > 0).length;
  const coverage = activeDays / 30;
  const cv = avg30 > 0 ? stdDev / avg30 : 1;
  const confidence = hasHistory ? Math.round(clamp(92 - cv * 22 - (1 - coverage) * 18, 55, 94)) : 50;

  const factors: ForecastFactor[] = [
    {
      label: 'Rata-rata penjualan harian',
      value: `${formatDecimal(baseline, 1)} ${unit}/hari`,
      hint: 'Gabungan 65% rata-rata 30 hari dan 35% rata-rata 7 hari terakhir.',
    },
    {
      label: 'Tren 7 hari',
      value: `${formatSignedNumber(Math.round(trendPercent))}%`,
      hint: 'Dibandingkan rata-rata 7 hari sebelumnya.',
    },
    {
      label: 'Waktu pengiriman supplier',
      value: `${leadTime} hari`,
      hint: `Lead time ${supplierName}.`,
    },
    {
      label: 'Stok pengaman',
      value: `${safetyStock} ${unit}`,
      hint: `Tingkat layanan 95% ditambah buffer sistem ${safetyStockBufferPercent}%.`,
    },
    {
      label: 'Titik pesan ulang',
      value: `${reorderPoint} ${unit}`,
      hint: 'Stok sebaiknya dipesan saat berada di bawah angka ini.',
    },
  ];

  const stockoutText =
    daysToStockout === null
      ? 'lebih dari 180 hari'
      : daysToStockout === 0
        ? 'sudah habis'
        : `sekitar ${daysToStockout} hari lagi`;

  let explanation: string;
  if (!hasHistory) {
    if (minimumNeed > 0) {
      explanation = `Belum ada riwayat penjualan ${name} dalam 60 hari terakhir, jadi prediksi permintaan belum bisa dihitung dari penjualan. Stok saat ini ${currentStock} ${unit}, di bawah batas minimum ${minStock} ${unit}. Stoqo menyarankan mengisi ${recommendedQty} ${unit} agar stok kembali ke batas minimum.`;
    } else {
      explanation = `Belum ada riwayat penjualan ${name} dalam 60 hari terakhir. Stok saat ini ${currentStock} ${unit} masih di atas batas minimum, jadi belum ada rekomendasi pemesanan. Prediksi akan terbentuk setelah penjualan tercatat.`;
    }
  } else if (recommendedQty > 0) {
    explanation = `Rata-rata penjualan ${name} ${formatDecimal(baseline, 1)} ${unit} per hari. Dengan stok ${currentStock} ${unit}, persediaan diperkirakan habis ${stockoutText}. Supplier membutuhkan ${leadTime} hari pengiriman. Kebutuhan 30 hari ke depan ${predicted30} ${unit} ditambah stok pengaman ${safetyStock} ${unit}; setelah dikurangi stok saat ini, disarankan memesan ${recommendedQty} ${unit}.`;
  } else if (overstock) {
    explanation = `Stok ${name} saat ini ${currentStock} ${unit}, sedangkan perkiraan kebutuhan 30 hari ke depan hanya ${predicted30} ${unit}. Persediaan masih berlebih, jadi belum perlu memesan. Pertimbangkan promosi atau tunda pembelian agar barang tidak menumpuk.`;
  } else {
    explanation = `Rata-rata penjualan ${name} ${formatDecimal(baseline, 1)} ${unit} per hari dengan perkiraan kebutuhan 30 hari ${predicted30} ${unit}. Stok saat ini ${currentStock} ${unit} diperkirakan masih cukup ${stockoutText}. Belum perlu memesan dalam waktu dekat.`;
  }

  // Data grafik: 30 hari aktual + 30 hari proyeksi. Titik terakhir data aktual menjadi jembatan kedua garis.
  const chart: ForecastChartPoint[] = [];
  for (let i = CHART_HISTORY_DAYS - 1; i >= 0; i -= 1) {
    const date = addDays(today, -i);
    const key = dayKey(date);
    const actual = history.get(key) ?? 0;
    chart.push({
      date: key,
      label: formatDayLabel(key, 'short'),
      actual,
      forecast: i === 0 ? actual : null,
    });
  }
  for (let d = 1; d <= CHART_HORIZON_DAYS; d += 1) {
    const date = addDays(today, d);
    const key = dayKey(date);
    chart.push({
      date: key,
      label: formatDayLabel(key, 'short'),
      actual: null,
      forecast: Math.round(projectedDaily(d) * 10) / 10,
    });
  }

  return {
    productId,
    name,
    sku,
    categoryName,
    unit,
    currentStock,
    minStock,
    maxStock,
    expiryDate,
    supplierId,
    supplierName,
    leadTimeDays: leadTime,
    price,
    avgDaily: Math.round(baseline * 10) / 10,
    avg7: Math.round(avg7 * 10) / 10,
    avg30: Math.round(avg30 * 10) / 10,
    trendPercent: Math.round(trendPercent * 10) / 10,
    stdDev: Math.round(stdDev * 10) / 10,
    rawSafety,
    rawDemand30: need30Raw,
    safetyStock,
    reorderPoint,
    predicted7,
    predicted14,
    predicted30,
    recommendedQty,
    daysToStockout,
    stockoutDate,
    urgency,
    urgencyLabel: URGENCY_LABEL[urgency],
    confidence,
    overstock,
    explanation,
    factors,
    chart,
    generatedAt: new Date().toISOString(),
  };
}

/** Menghitung prediksi seluruh barang dari database menggunakan data penjualan terkini. */
export async function getForecastPayload(): Promise<ForecastPayload> {
  const today = startOfUtcDay(todayUtc());
  // Prediksi berangkat dari hari terakhir yang memiliki data penjualan. Bila hari ini belum
  // tercatat penjualan (mis. data contoh belum diperbarui), proyeksi disambungkan dari hari
  // terakhir data aktual sehingga grafik tidak terjun ke nol di titik jembatan.
  const latestSale = await prisma.sale.aggregate({ _max: { date: true } });
  const latestSaleDate = latestSale._max.date ? startOfUtcDay(latestSale._max.date) : null;
  const asOf = latestSaleDate && dayKey(latestSaleDate) < dayKey(today) ? latestSaleDate : today;
  const since = addDays(asOf, -(HISTORY_DAYS - 1));
  const [products, sales, settings] = await Promise.all([
    prisma.product.findMany({
      include: { category: true, supplier: true, inventory: true },
      orderBy: { name: 'asc' },
    }),
    prisma.sale.groupBy({
      by: ['productId', 'date'],
      where: { date: { gte: since, lte: asOf } },
      _sum: { quantity: true },
    }),
    getSettings(),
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

  const items = products.map((product) =>
    computeForecast({
      productId: product.id,
      name: product.name,
      sku: product.sku,
      categoryName: product.category.name,
      unit: product.unit,
      price: product.price,
      supplierId: product.supplierId,
      supplierName: product.supplier.name,
      leadTimeDays: product.supplier.leadTimeDays,
      currentStock: product.inventory?.quantity ?? 0,
      minStock: product.inventory?.minStock ?? 0,
      maxStock: product.inventory?.maxStock ?? 0,
      expiryDate: product.inventory?.expiryDate ? dayKey(product.inventory.expiryDate) : null,
      history: historyByProduct.get(product.id) ?? new Map<string, number>(),
      safetyStockBufferPercent: settings.safetyStockBufferPercent,
      today: asOf,
    })
  );

  items.sort((a, b) => {
    const urgencyDiff = URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency];
    if (urgencyDiff !== 0) return urgencyDiff;
    if (b.recommendedQty !== a.recommendedQty) return b.recommendedQty - a.recommendedQty;
    return a.name.localeCompare(b.name, 'id');
  });

  const summary: ForecastSummaryDTO = {
    totalProducts: items.length,
    needOrderCount: items.filter((item) => item.recommendedQty > 0).length,
    criticalCount: items.filter((item) => item.urgency === 'KRITIS').length,
    predicted7Total: items.reduce((sum, item) => sum + item.predicted7, 0),
    predicted14Total: items.reduce((sum, item) => sum + item.predicted14, 0),
    predicted30Total: items.reduce((sum, item) => sum + item.predicted30, 0),
    avgConfidence: items.length ? Math.round(items.reduce((sum, item) => sum + item.confidence, 0) / items.length) : 0,
  };

  return {
    items,
    summary,
    settings: {
      safetyStockBufferPercent: settings.safetyStockBufferPercent,
      expiryWarningDays: settings.expiryWarningDays,
    },
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Rekomendasi pemesanan: barang dengan kebutuhan positif, dilengkapi status pesanan aktif.
 * `precomputed` dapat diisi bila pemanggil sudah menghitung payload prediksi agar tidak dihitung ulang.
 */
export async function getRecommendations(precomputed?: ForecastPayload): Promise<RecommendationDTO[]> {
  const [payload, activeOrders] = await Promise.all([
    precomputed ?? getForecastPayload(),
    prisma.purchaseOrder.findMany({
      where: { status: { in: ['SUBMITTED', 'APPROVED'] } },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const activeByProduct = new Map<string, (typeof activeOrders)[number]>();
  for (const order of activeOrders) {
    if (!activeByProduct.has(order.productId)) activeByProduct.set(order.productId, order);
  }

  return payload.items
    .filter((item) => item.recommendedQty > 0)
    .map((item) => {
      const order = activeByProduct.get(item.productId);
      return {
        productId: item.productId,
        name: item.name,
        sku: item.sku,
        categoryName: item.categoryName,
        unit: item.unit,
        currentStock: item.currentStock,
        minStock: item.minStock,
        maxStock: item.maxStock,
        predicted7: item.predicted7,
        predicted14: item.predicted14,
        predicted30: item.predicted30,
        recommendedQty: item.recommendedQty,
        supplierId: item.supplierId,
        supplierName: item.supplierName,
        supplierLeadTime: item.leadTimeDays,
        price: item.price,
        estimatedCost: item.recommendedQty * item.price,
        urgency: item.urgency,
        urgencyLabel: item.urgencyLabel,
        daysToStockout: item.daysToStockout,
        stockStatus: item.currentStock <= 0 ? 'HABIS' : item.currentStock <= item.minStock ? 'HAMPIR_HABIS' : item.maxStock > 0 && item.currentStock >= item.maxStock ? 'MENUMPUK' : 'AMAN',
        activeOrder: order
          ? {
              id: order.id,
              orderNumber: order.orderNumber,
              productId: order.productId,
              productName: item.name,
              productSku: item.sku,
              categoryName: item.categoryName,
              unit: item.unit,
              supplierId: order.supplierId,
              supplierName: item.supplierName,
              supplierLeadTime: item.leadTimeDays,
              quantity: order.quantity,
              unitPrice: order.unitPrice,
              estimatedTotal: order.estimatedTotal,
              status: order.status,
              statusLabel: orderStatusLabel(order.status),
              notes: order.notes,
              recommendedQty: order.recommendedQty,
              cancelReason: order.cancelReason,
              createdById: order.createdById,
              createdByName: '',
              approvedByName: null,
              createdAt: order.createdAt.toISOString(),
              approvedAt: order.approvedAt?.toISOString() ?? null,
              receivedAt: order.receivedAt?.toISOString() ?? null,
              cancelledAt: order.cancelledAt?.toISOString() ?? null,
              currentStock: item.currentStock,
              predicted30Now: item.predicted30,
              recommendedQtyNow: item.recommendedQty,
            }
          : null,
      };
    });
}
