import 'server-only';
import { prisma } from '@/lib/prisma';
import { getSettings } from '@/lib/settings';
import { syncInventoryAlerts } from '@/lib/services/alerts';
import { getForecastPayload, getRecommendations } from '@/lib/services/forecast';
import { can } from '@/lib/roles';
import { serializeNotification } from '@/lib/services/notifications';
import { serializeProduct, getProductDetailById, type ProductInput, type StockMovementInput } from '@/lib/services/products';
import { TRANSACTION_TYPE_LABEL } from '@/lib/orders';
import {
  addDays,
  dayKey,
  formatDayLabel,
  startOfUtcDay,
  todayUtc,
} from '@/lib/utils';
import type { SessionUser } from '@/lib/auth';
import type { DashboardData, ProductDTO } from '@/types/stoqo';

export async function getDashboardData(user: SessionUser): Promise<DashboardData> {
  await syncInventoryAlerts();

  const today = todayUtc();
  // Ujung grafik penjualan mengikuti hari terakhir yang memiliki data penjualan.
  // Bila hari ini belum ada transaksi penjualan (mis. data contoh belum diperbarui),
  // rentang 7 hari tetap berakhir di hari terakhir yang datanya lengkap agar tren tidak terlihat turun palsu.
  const latestSale = await prisma.sale.aggregate({ _max: { date: true } });
  const latestSaleDate = latestSale._max.date ? startOfUtcDay(latestSale._max.date) : null;
  const anchor = latestSaleDate && dayKey(latestSaleDate) < dayKey(today) ? latestSaleDate : today;
  const since7 = addDays(anchor, -6);
  const since14 = addDays(anchor, -13);

  const [
    settings,
    productsRaw,
    salesRows,
    notificationsRaw,
    pendingOrders,
    recentTransactions,
    forecastPayload,
    userCount,
    unreadNotifications,
  ] = await Promise.all([
      getSettings(),
      prisma.product.findMany({
        include: { category: true, supplier: true, inventory: true },
        orderBy: { name: 'asc' },
      }),
      prisma.sale.groupBy({
        by: ['date'],
        where: { date: { gte: since14, lte: anchor } },
        _sum: { quantity: true, revenue: true },
      }),
      prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 5,
      }),
      prisma.purchaseOrder.count({ where: { status: 'SUBMITTED' } }),
      prisma.stockTransaction.findMany({
        include: { product: true, user: true },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      getForecastPayload(),
      prisma.user.count(),
      prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    ]);

  // Rekomendasi memakai payload prediksi yang sama agar tidak dihitung dua kali.
  const recommendations = await getRecommendations(forecastPayload);

  const products = productsRaw.map((product) => serializeProduct(product, settings, today));

  // Penjualan 7 hari terakhir (isi 0 untuk hari tanpa penjualan).
  const salesByDay = new Map<string, { quantity: number; revenue: number }>();
  for (const row of salesRows) {
    salesByDay.set(dayKey(row.date), {
      quantity: row._sum.quantity ?? 0,
      revenue: row._sum.revenue ?? 0,
    });
  }
  const sales7 = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(since7, index);
    const key = dayKey(date);
    const found = salesByDay.get(key);
    return {
      date: key,
      label: formatDayLabel(key, 'weekday'),
      units: found?.quantity ?? 0,
      revenue: found?.revenue ?? 0,
    };
  });
  const previous7 = Array.from({ length: 7 }, (_, index) => {
    const key = dayKey(addDays(since14, index));
    return salesByDay.get(key)?.quantity ?? 0;
  });
  const units7 = sales7.reduce((sum, point) => sum + point.units, 0);
  const previousUnits7 = previous7.reduce((sum, value) => sum + value, 0);
  const revenue7 = sales7.reduce((sum, point) => sum + point.revenue, 0);
  const sales7ChangePercent = previousUnits7 > 0 ? ((units7 - previousUnits7) / previousUnits7) * 100 : null;

  // Klasifikasi kondisi untuk KPI.
  const lowStockCount = products.filter((product) => product.quantity <= product.minStock).length;
  const outOfStockCount = products.filter((product) => product.quantity <= 0).length;
  const almostOutCount = products.filter((product) => product.status === 'HAMPIR_HABIS').length;
  const nearExpiryCount = products.filter((product) => product.expiryState === 'SOON').length;
  const expiredCount = products.filter((product) => product.expiryState === 'EXPIRED' && product.quantity > 0).length;
  const safeCount = products.filter((product) => product.status === 'AMAN').length;
  const overstockCount = products.filter((product) => product.status === 'MENUMPUK').length;

  // Barang yang perlu perhatian, diurutkan dari yang paling mendesak.
  const priorityOf = (product: ProductDTO): number => {
    if (product.status === 'HABIS') return 0;
    if (product.status === 'KEDALUWARSA') return 1;
    if (product.status === 'HAMPIR_HABIS') return 2;
    if (product.expiryState === 'SOON') return 3;
    if (product.status === 'MENUMPUK') return 4;
    return 9;
  };
  const attention = products
    .filter((product) => priorityOf(product) < 9)
    .sort((a, b) => priorityOf(a) - priorityOf(b) || a.quantity - b.quantity || a.name.localeCompare(b.name, 'id'))
    .slice(0, 5)
    .map((product) => ({
      productId: product.id,
      name: product.name,
      sku: product.sku,
      categoryName: product.categoryName,
      quantity: product.quantity,
      minStock: product.minStock,
      unit: product.unit,
      status: product.status,
      daysToExpiry: product.daysToExpiry,
    }));

  // Rekomendasi utama: utamakan yang belum memiliki pesanan aktif.
  const topRecommendations = [...recommendations]
    .sort((a, b) => Number(Boolean(a.activeOrder)) - Number(Boolean(b.activeOrder)) || b.recommendedQty - a.recommendedQty)
    .slice(0, 4)
    .map((item) => ({
      productId: item.productId,
      name: item.name,
      supplierName: item.supplierName,
      currentStock: item.currentStock,
      recommendedQty: item.recommendedQty,
      predicted30: item.predicted30,
      urgency: item.urgency,
      urgencyLabel: item.urgencyLabel,
      unit: item.unit,
    }));

  // Total unit stok per kategori.
  const categoryMap = new Map<string, { categoryId: string; name: string; quantity: number; productCount: number }>();
  for (const product of products) {
    const current = categoryMap.get(product.categoryId) ?? {
      categoryId: product.categoryId,
      name: product.categoryName,
      quantity: 0,
      productCount: 0,
    };
    current.quantity += product.quantity;
    current.productCount += 1;
    categoryMap.set(product.categoryId, current);
  }
  const categoryBreakdown = Array.from(categoryMap.values()).sort((a, b) => b.quantity - a.quantity);

  // Ringkasan prediksi kebutuhan hanya dikirim ke peran yang berhak melihat prediksi.
  const forecast = can(user.role, 'forecast.view')
    ? {
        predicted7Total: forecastPayload.summary.predicted7Total,
        predicted14Total: forecastPayload.summary.predicted14Total,
        predicted30Total: forecastPayload.summary.predicted30Total,
        needOrderCount: forecastPayload.summary.needOrderCount,
        criticalCount: forecastPayload.summary.criticalCount,
      }
    : null;

  return {
    generatedAt: new Date().toISOString(),
    kpis: {
      totalStock: products.reduce((sum, product) => sum + product.quantity, 0),
      totalProducts: products.length,
      lowStockCount,
      almostOutCount,
      outOfStockCount,
      nearExpiryCount,
      expiredCount,
      safeCount,
      overstockCount,
      stockValue: products.reduce((sum, product) => sum + product.stockValue, 0),
      sales7: units7,
      revenue7,
      pendingOrders,
    },
    sales7,
    sales7ChangePercent: sales7ChangePercent === null ? null : Math.round(sales7ChangePercent * 10) / 10,
    notifications: notificationsRaw.map(serializeNotification),
    attention,
    topRecommendations,
    recentTransactions: recentTransactions.map((txn) => ({
      id: txn.id,
      productId: txn.productId,
      productName: txn.product.name,
      type: txn.type,
      typeLabel: TRANSACTION_TYPE_LABEL[txn.type] ?? txn.type,
      quantity: txn.quantity,
      stockAfter: txn.stockAfter,
      unit: txn.product.unit,
      createdAt: txn.createdAt.toISOString(),
      userName: txn.user?.name ?? null,
    })),
    categoryBreakdown,
    salesThrough: dayKey(anchor),
    salesThroughToday: dayKey(anchor) === dayKey(today),
    unreadNotifications,
    userCount,
    forecast,
  };
}

/** Ekspor ulang agar halaman detail dapat memakai tipe yang sama. */
export type { ProductInput, StockMovementInput };
export { serializeProduct, getProductDetailById };
