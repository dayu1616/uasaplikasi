import 'server-only';
import { prisma } from '@/lib/prisma';
import { getSettings } from '@/lib/settings';
import { orderStatusLabel } from '@/lib/orders';
import { serializeProduct } from '@/lib/services/products';
import { todayUtc } from '@/lib/utils';
import type {
  PurchaseOrderStatus,
  SupplierOrderDTO,
  SupplierOverviewDTO,
  SupplierProductDTO,
  SuppliersPageData,
} from '@/types/stoqo';

const DAY_MS = 86_400_000;

/**
 * Ringkasan manajemen pemasok: produk yang dipasok, waktu kirim, status pesanan,
 * dan riwayat pengiriman. Semua angka dihitung dari data yang tersimpan di database.
 */
export async function getSuppliersPageData(): Promise<SuppliersPageData> {
  const today = todayUtc();
  const [settings, suppliers] = await Promise.all([
    getSettings(),
    prisma.supplier.findMany({
      include: {
        products: {
          include: { category: true, supplier: true, inventory: true },
          orderBy: { name: 'asc' },
        },
        orders: {
          include: { product: true },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        },
      },
      orderBy: { name: 'asc' },
    }),
  ]);

  const overviews: SupplierOverviewDTO[] = suppliers.map((supplier) => {
    const products: SupplierProductDTO[] = supplier.products.map((raw) => {
      const product = serializeProduct(raw, settings, today);
      return {
        id: product.id,
        sku: product.sku,
        name: product.name,
        categoryName: product.categoryName,
        unit: product.unit,
        price: product.price,
        quantity: product.quantity,
        minStock: product.minStock,
        stockValue: product.stockValue,
        status: product.status,
      };
    });

    const orders: SupplierOrderDTO[] = supplier.orders.map((order) => {
      const deliveryDays =
        order.status === 'RECEIVED' && order.receivedAt
          ? Math.max(0, Math.round((order.receivedAt.getTime() - (order.approvedAt ?? order.createdAt).getTime()) / DAY_MS))
          : null;
      return {
        id: order.id,
        orderNumber: order.orderNumber,
        productName: order.product.name,
        productSku: order.product.sku,
        unit: order.product.unit,
        quantity: order.quantity,
        estimatedTotal: order.estimatedTotal,
        status: order.status,
        statusLabel: orderStatusLabel(order.status),
        createdAt: order.createdAt.toISOString(),
        approvedAt: order.approvedAt?.toISOString() ?? null,
        receivedAt: order.receivedAt?.toISOString() ?? null,
        cancelledAt: order.cancelledAt?.toISOString() ?? null,
        cancelReason: order.cancelReason,
        deliveryDays,
      };
    });

    const statusCounts: Record<PurchaseOrderStatus, number> = { SUBMITTED: 0, APPROVED: 0, RECEIVED: 0, CANCELLED: 0 };
    for (const order of orders) statusCounts[order.status] += 1;

    const receivedOrders = orders
      .filter((order) => order.status === 'RECEIVED')
      .sort((a, b) => new Date(b.receivedAt ?? b.createdAt).getTime() - new Date(a.receivedAt ?? a.createdAt).getTime());
    const deliverySamples = orders.filter((order) => order.deliveryDays !== null);
    const averageDeliveryDays = deliverySamples.length
      ? Math.round((deliverySamples.reduce((sum, order) => sum + (order.deliveryDays ?? 0), 0) / deliverySamples.length) * 10) / 10
      : null;

    return {
      id: supplier.id,
      code: supplier.code,
      name: supplier.name,
      contactName: supplier.contactName,
      email: supplier.email,
      phone: supplier.phone,
      city: supplier.city,
      leadTimeDays: supplier.leadTimeDays,
      products,
      productCount: products.length,
      totalStock: products.reduce((sum, product) => sum + product.quantity, 0),
      stockValue: products.reduce((sum, product) => sum + product.stockValue, 0),
      lowStockCount: products.filter((product) => product.quantity <= product.minStock).length,
      orders,
      orderCount: orders.length,
      statusCounts,
      activeOrders: orders.filter((order) => order.status === 'SUBMITTED' || order.status === 'APPROVED'),
      lastDelivery: receivedOrders[0] ?? null,
      averageDeliveryDays,
    };
  });

  const productCount = overviews.reduce((sum, supplier) => sum + supplier.productCount, 0);
  const averageLeadTime = overviews.length
    ? Math.round((overviews.reduce((sum, supplier) => sum + supplier.leadTimeDays, 0) / overviews.length) * 10) / 10
    : 0;

  return {
    generatedAt: new Date().toISOString(),
    suppliers: overviews,
    cities: Array.from(new Set(overviews.map((supplier) => supplier.city))).sort((a, b) => a.localeCompare(b, 'id')),
    summary: {
      supplierCount: overviews.length,
      productCount,
      averageLeadTime,
      activeOrderCount: overviews.reduce((sum, supplier) => sum + supplier.activeOrders.length, 0),
      receivedOrderCount: overviews.reduce((sum, supplier) => sum + supplier.statusCounts.RECEIVED, 0),
    },
  };
}
