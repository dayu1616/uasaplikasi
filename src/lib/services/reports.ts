import 'server-only';
import { prisma } from '@/lib/prisma';
import { TRANSACTION_TYPE_LABEL } from '@/lib/orders';
import type { ReportRangeResult } from '@/lib/report-range';
import {
  addDays,
  dayKey,
  formatDayLabel,
} from '@/lib/utils';
import type { ReportData, ReportProductRow } from '@/types/stoqo';

type ValidRange = Extract<ReportRangeResult, { ok: true }>;

export async function getReportData(rangeResult: ValidRange): Promise<ReportData> {
  const { from, to, range } = rangeResult;
  const endExclusive = addDays(to, 1);
  const dayCount = range.days;

  const [products, salesByDay, salesByProduct, transactions, stockoutGroups] = await Promise.all([
    prisma.product.findMany({
      include: { category: true, inventory: true },
      orderBy: { name: 'asc' },
    }),
    prisma.sale.groupBy({
      by: ['date'],
      where: { date: { gte: from, lte: to } },
      _sum: { quantity: true, revenue: true },
    }),
    prisma.sale.groupBy({
      by: ['productId'],
      where: { date: { gte: from, lte: to } },
      _sum: { quantity: true, revenue: true },
    }),
    prisma.stockTransaction.findMany({
      where: { createdAt: { gte: from, lt: endExclusive } },
      include: { product: true, user: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 2000,
    }),
    prisma.stockoutEvent.groupBy({
      by: ['productId'],
      where: { occurredAt: { gte: from, lt: endExclusive } },
      _count: { _all: true },
      _max: { occurredAt: true },
    }),
  ]);

  const salesDayMap = new Map<string, { units: number; revenue: number }>();
  for (const row of salesByDay) {
    salesDayMap.set(dayKey(row.date), {
      units: row._sum.quantity ?? 0,
      revenue: row._sum.revenue ?? 0,
    });
  }

  const dailySales: ReportData['dailySales'] = [];
  const stockMovement: ReportData['stockMovement'] = [];
  for (let i = 0; i < dayCount; i += 1) {
    const date = addDays(from, i);
    const key = dayKey(date);
    const sales = salesDayMap.get(key);
    dailySales.push({
      date: key,
      label: formatDayLabel(key, 'short'),
      units: sales?.units ?? 0,
      revenue: sales?.revenue ?? 0,
    });
  }
  for (let i = 0; i < dayCount; i += 1) {
    stockMovement.push({
      date: dayKey(addDays(from, i)),
      label: formatDayLabel(addDays(from, i), 'short'),
      masuk: 0,
      keluar: 0,
    });
  }
  const movementByKey = new Map(stockMovement.map((row) => [row.date, row]));
  let stockIn = 0;
  let stockOut = 0;
  for (const txn of transactions) {
    if (txn.quantity > 0) stockIn += txn.quantity;
    else stockOut += Math.abs(txn.quantity);
    const key = dayKey(txn.createdAt);
    const bucket = movementByKey.get(key);
    if (bucket) {
      if (txn.quantity > 0) bucket.masuk += txn.quantity;
      else bucket.keluar += Math.abs(txn.quantity);
    }
  }

  const salesProductMap = new Map<string, { units: number; revenue: number }>();
  for (const row of salesByProduct) {
    salesProductMap.set(row.productId, {
      units: row._sum.quantity ?? 0,
      revenue: row._sum.revenue ?? 0,
    });
  }

  const productRows: ReportProductRow[] = products.map((product) => {
    const sales = salesProductMap.get(product.id);
    return {
      productId: product.id,
      name: product.name,
      sku: product.sku,
      categoryName: product.category.name,
      unit: product.unit,
      unitsSold: sales?.units ?? 0,
      revenue: sales?.revenue ?? 0,
      currentStock: product.inventory?.quantity ?? 0,
    };
  });

  const topProducts = [...productRows]
    .sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue || a.name.localeCompare(b.name, 'id'))
    .slice(0, 5);
  const bottomProducts = [...productRows]
    .sort((a, b) => a.unitsSold - b.unitsSold || a.revenue - b.revenue || a.name.localeCompare(b.name, 'id'))
    .slice(0, 5);

  const productById = new Map(products.map((product) => [product.id, product]));
  const stockouts = stockoutGroups
    .map((group) => {
      const product = productById.get(group.productId);
      if (!product) return null;
      return {
        productId: group.productId,
        name: product.name,
        sku: product.sku,
        categoryName: product.category.name,
        unit: product.unit,
        count: group._count._all,
        lastOccurredAt: (group._max.occurredAt ?? new Date()).toISOString(),
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'id'));

  const unitsSold = dailySales.reduce((sum, row) => sum + row.units, 0);
  const revenue = dailySales.reduce((sum, row) => sum + row.revenue, 0);

  return {
    range,
    generatedAt: new Date().toISOString(),
    summary: {
      unitsSold,
      revenue,
      stockIn,
      stockOut,
      transactionCount: transactions.length,
      stockoutEvents: stockouts.reduce((sum, row) => sum + row.count, 0),
      productsSold: productRows.filter((row) => row.unitsSold > 0).length,
    },
    dailySales,
    stockMovement,
    topProducts,
    bottomProducts,
    stockouts,
    transactions: transactions.map((txn) => ({
      id: txn.id,
      productName: txn.product.name,
      productSku: txn.product.sku,
      unit: txn.product.unit,
      type: txn.type,
      typeLabel: TRANSACTION_TYPE_LABEL[txn.type] ?? txn.type,
      quantity: txn.quantity,
      stockBefore: txn.stockBefore,
      stockAfter: txn.stockAfter,
      note: txn.note,
      reference: txn.reference,
      userName: txn.user?.name ?? null,
      createdAt: txn.createdAt.toISOString(),
    })),
  };
}
