import 'server-only';
import type { OrderStatus, Prisma } from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { AppError } from '@/lib/errors';
import { orderStatusLabel } from '@/lib/orders';
import { notifyUsers, syncInventoryAlerts } from '@/lib/services/alerts';
import { getForecastPayload, getRecommendations } from '@/lib/services/forecast';
import { formatDateOnly, formatNumber, todayKey } from '@/lib/utils';
import type { createOrderSchema, orderActionSchema } from '@/lib/validations';
import type { SessionUser } from '@/lib/auth';
import type {
  ForecastResultDTO,
  PurchaseOrderDTO,
  RecommendationDTO,
} from '@/types/stoqo';

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type OrderActionInput = z.infer<typeof orderActionSchema>;

type OrderWithRelations = Prisma.PurchaseOrderGetPayload<{
  include: {
    product: { include: { category: true; inventory: true } };
    supplier: true;
    createdBy: true;
    approvedBy: true;
  };
}>;

const ORDER_INCLUDE = {
  product: { include: { category: true, inventory: true } },
  supplier: true,
  createdBy: true,
  approvedBy: true,
} satisfies Prisma.PurchaseOrderInclude;

function serializeOrder(order: OrderWithRelations, forecast?: ForecastResultDTO): PurchaseOrderDTO {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    productId: order.productId,
    productName: order.product.name,
    productSku: order.product.sku,
    categoryName: order.product.category.name,
    unit: order.product.unit,
    supplierId: order.supplierId,
    supplierName: order.supplier.name,
    supplierLeadTime: order.supplier.leadTimeDays,
    quantity: order.quantity,
    unitPrice: order.unitPrice,
    estimatedTotal: order.estimatedTotal,
    status: order.status,
    statusLabel: orderStatusLabel(order.status),
    notes: order.notes,
    recommendedQty: order.recommendedQty,
    cancelReason: order.cancelReason,
    createdById: order.createdById,
    createdByName: order.createdBy.name,
    approvedByName: order.approvedBy?.name ?? null,
    createdAt: order.createdAt.toISOString(),
    approvedAt: order.approvedAt?.toISOString() ?? null,
    receivedAt: order.receivedAt?.toISOString() ?? null,
    cancelledAt: order.cancelledAt?.toISOString() ?? null,
    currentStock: order.product.inventory?.quantity ?? 0,
    predicted30Now: forecast?.predicted30 ?? 0,
    recommendedQtyNow: forecast?.recommendedQty ?? 0,
  };
}

async function fetchOrder(id: string): Promise<OrderWithRelations | null> {
  return prisma.purchaseOrder.findUnique({ where: { id }, include: ORDER_INCLUDE });
}

function forecastMap(items: ForecastResultDTO[]): Map<string, ForecastResultDTO> {
  return new Map(items.map((item) => [item.productId, item]));
}

export interface OrdersPageData {
  recommendations: RecommendationDTO[];
  orders: PurchaseOrderDTO[];
  summary: {
    needOrder: number;
    submitted: number;
    approved: number;
    receivedThisMonth: number;
    totalActiveValue: number;
  };
}

export async function getOrdersPageData(): Promise<OrdersPageData> {
  const [recommendations, orders, payload] = await Promise.all([
    getRecommendations(),
    prisma.purchaseOrder.findMany({ include: ORDER_INCLUDE, orderBy: { createdAt: 'desc' } }),
    getForecastPayload(),
  ]);
  const map = forecastMap(payload.items);
  const serialized = orders.map((order) => serializeOrder(order, map.get(order.productId)));

  const now = new Date();
  const receivedThisMonth = serialized.filter((order) => {
    if (order.status !== 'RECEIVED' || !order.receivedAt) return false;
    const received = new Date(order.receivedAt);
    return received.getUTCFullYear() === now.getUTCFullYear() && received.getUTCMonth() === now.getUTCMonth();
  }).length;

  return {
    recommendations,
    orders: serialized,
    summary: {
      needOrder: recommendations.filter((item) => !item.activeOrder).length,
      submitted: serialized.filter((order) => order.status === 'SUBMITTED').length,
      approved: serialized.filter((order) => order.status === 'APPROVED').length,
      receivedThisMonth,
      totalActiveValue: serialized
        .filter((order) => order.status === 'SUBMITTED' || order.status === 'APPROVED')
        .reduce((sum, order) => sum + order.estimatedTotal, 0),
    },
  };
}

async function generateOrderNumber(): Promise<string> {
  const datePart = todayKey().replace(/-/g, '');
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const suffix = String(Math.floor(1000 + Math.random() * 9000));
    const orderNumber = `PO-${datePart}-${suffix}`;
    const exists = await prisma.purchaseOrder.findUnique({ where: { orderNumber }, select: { id: true } });
    if (!exists) return orderNumber;
  }
  return `PO-${datePart}-${Date.now().toString().slice(-6)}`;
}

export async function createPurchaseOrder(
  input: CreateOrderInput,
  user: SessionUser
): Promise<{ order: PurchaseOrderDTO; message: string }> {
  const [payload, product] = await Promise.all([
    getForecastPayload(),
    prisma.product.findUnique({
      where: { id: input.productId },
      include: { supplier: true, inventory: true, category: true },
    }),
  ]);
  if (!product) {
    throw new AppError('Barang tidak ditemukan.', 404, { productId: 'Barang tidak ditemukan. Muat ulang halaman.' });
  }
  const forecast = payload.items.find((item) => item.productId === product.id);

  const active = await prisma.purchaseOrder.findFirst({
    where: { productId: product.id, status: { in: ['SUBMITTED', 'APPROVED'] } },
    select: { orderNumber: true },
  });
  if (active) {
    throw new AppError(
      `Masih ada pesanan aktif ${active.orderNumber} untuk ${product.name}. Selesaikan atau batalkan pesanan tersebut terlebih dahulu.`,
      409,
      { productId: 'Barang ini masih memiliki pesanan aktif.' }
    );
  }

  const orderNumber = await generateOrderNumber();
  const created = await prisma.purchaseOrder.create({
    data: {
      orderNumber,
      productId: product.id,
      supplierId: product.supplierId,
      quantity: input.quantity,
      unitPrice: product.price,
      estimatedTotal: input.quantity * product.price,
      status: 'SUBMITTED',
      notes: input.notes ?? null,
      recommendedQty: forecast?.recommendedQty ?? null,
      createdById: user.id,
    },
    include: ORDER_INCLUDE,
  });

  await notifyUsers({
    type: 'ORDER_UPDATE',
    severity: 'INFO',
    title: `Pesanan baru ${orderNumber}`,
    message: `${user.name} membuat pesanan ${formatNumber(input.quantity)} ${product.unit} ${product.name} dari ${product.supplier.name}. Menunggu persetujuan Manajer Toko.`,
    link: `/pemesanan?tab=pesanan&order=${created.id}`,
    productId: product.id,
    orderId: created.id,
    dedupeBase: `order:${created.id}:SUBMITTED`,
  });

  return {
    order: serializeOrder(created, forecast),
    message: `Pesanan ${orderNumber} dibuat dan menunggu persetujuan Manajer Toko.`,
  };
}

export async function updatePurchaseOrderStatus(
  id: string,
  input: OrderActionInput,
  user: SessionUser
): Promise<{ order: PurchaseOrderDTO; message: string }> {
  const existing = await fetchOrder(id);
  if (!existing) throw new AppError('Pesanan tidak ditemukan.', 404);

  const finished = existing.status === 'RECEIVED' || existing.status === 'CANCELLED';

  if (input.action === 'APPROVE') {
    if (existing.status !== 'SUBMITTED') {
      throw new AppError(
        existing.status === 'APPROVED'
          ? 'Pesanan ini sudah disetujui.'
          : finished
            ? 'Pesanan yang sudah selesai atau dibatalkan tidak dapat disetujui.'
            : 'Pesanan tidak dapat disetujui pada status saat ini.',
        409
      );
    }
    const updated = await prisma.purchaseOrder.updateMany({
      where: { id, status: 'SUBMITTED' },
      data: { status: 'APPROVED', approvedById: user.id, approvedAt: new Date() },
    });
    if (updated.count === 0) throw new AppError('Status pesanan sudah berubah. Muat ulang halaman lalu coba lagi.', 409);

    await notifyUsers({
      type: 'ORDER_UPDATE',
      severity: 'INFO',
      title: `Pesanan ${existing.orderNumber} disetujui`,
      message: `${existing.createdBy.name === user.name ? 'Pesanan' : `Pesanan dari ${existing.createdBy.name}`} untuk ${formatNumber(existing.quantity)} ${existing.product.unit} ${existing.product.name} disetujui oleh ${user.name}. Tim pengadaan dapat memproses pengiriman.`,
      link: `/pemesanan?tab=pesanan&order=${id}`,
      productId: existing.productId,
      orderId: id,
      dedupeBase: `order:${id}:APPROVED`,
    });
  } else if (input.action === 'CANCEL') {
    if (finished) {
      throw new AppError(
        existing.status === 'RECEIVED'
          ? 'Pesanan yang sudah diterima tidak dapat dibatalkan.'
          : 'Pesanan ini sudah dibatalkan sebelumnya.',
        409
      );
    }
    const reason = input.reason?.trim() || `Dibatalkan oleh ${user.name}`;
    const updated = await prisma.purchaseOrder.updateMany({
      where: { id, status: { in: ['SUBMITTED', 'APPROVED'] } },
      data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: reason },
    });
    if (updated.count === 0) throw new AppError('Status pesanan sudah berubah. Muat ulang halaman lalu coba lagi.', 409);

    await notifyUsers({
      type: 'ORDER_UPDATE',
      severity: 'INFO',
      title: `Pesanan ${existing.orderNumber} dibatalkan`,
      message: `Pesanan ${formatNumber(existing.quantity)} ${existing.product.unit} ${existing.product.name} dibatalkan oleh ${user.name}. Alasan: ${reason}.`,
      link: `/pemesanan?tab=pesanan&order=${id}`,
      productId: existing.productId,
      orderId: id,
      dedupeBase: `order:${id}:CANCELLED`,
    });
  } else {
    // RECEIVE
    if (existing.status !== 'APPROVED') {
      throw new AppError(
        existing.status === 'SUBMITTED'
          ? 'Pesanan harus disetujui Manajer Toko terlebih dahulu sebelum barang dapat diterima.'
          : existing.status === 'RECEIVED'
            ? 'Pesanan ini sudah ditandai diterima sebelumnya.'
            : 'Pesanan yang dibatalkan tidak dapat diterima.',
        409
      );
    }

    const receiveResult = await prisma.$transaction(async (tx) => {
      const updated = await tx.purchaseOrder.updateMany({
        where: { id, status: 'APPROVED' },
        data: { status: 'RECEIVED', receivedAt: new Date() },
      });
      if (updated.count === 0) {
        throw new AppError('Status pesanan sudah berubah. Muat ulang halaman lalu coba lagi.', 409);
      }

      const inventory = await tx.inventory.findUnique({ where: { productId: existing.productId } });
      const before = inventory?.quantity ?? 0;
      const after = before + existing.quantity;

      if (inventory) {
        await tx.inventory.update({ where: { productId: existing.productId }, data: { quantity: after } });
      } else {
        await tx.inventory.create({
          data: { productId: existing.productId, quantity: after, minStock: 10, maxStock: Math.max(100, after * 2) },
        });
      }

      const txn = await tx.stockTransaction.create({
        data: {
          productId: existing.productId,
          userId: user.id,
          type: 'RECEIPT',
          quantity: existing.quantity,
          stockBefore: before,
          stockAfter: after,
          note: `Penerimaan pesanan ${existing.orderNumber} dari ${existing.supplier.name}`,
          reference: existing.orderNumber,
        },
      });

      return { before, after, transactionId: txn.id };
    });

    await notifyUsers({
      type: 'ORDER_UPDATE',
      severity: 'SUCCESS',
      title: `Pesanan ${existing.orderNumber} diterima`,
      message: `${formatNumber(existing.quantity)} ${existing.product.unit} ${existing.product.name} dari ${existing.supplier.name} telah diterima. Stok bertambah dari ${formatNumber(receiveResult.before)} menjadi ${formatNumber(receiveResult.after)} ${existing.product.unit}.`,
      link: `/barang?produk=${existing.productId}`,
      productId: existing.productId,
      orderId: id,
      dedupeBase: `order:${id}:RECEIVED:${receiveResult.transactionId}`,
    });
    await syncInventoryAlerts();
  }

  const [fresh, forecastPayload] = await Promise.all([fetchOrder(id), getForecastPayload()]);
  if (!fresh) throw new AppError('Pesanan gagal dimuat kembali.', 500);
  const forecast = forecastPayload.items.find((item) => item.productId === fresh.productId);

  const messages: Record<OrderActionInput['action'], string> = {
    APPROVE: `Pesanan ${fresh.orderNumber} disetujui.`,
    CANCEL: `Pesanan ${fresh.orderNumber} dibatalkan.`,
    RECEIVE: `Pesanan ${fresh.orderNumber} diterima. Stok ${fresh.product.name} kini ${formatNumber(fresh.product.inventory?.quantity ?? 0)} ${fresh.product.unit}.`,
  };
  return { order: serializeOrder(fresh, forecast), message: messages[input.action] };
}

/** Format ringkas untuk pesan kesalahan stok (dipakai di pengujian/log). */
export function formatOrderDate(value: Date | string | null): string {
  return value ? formatDateOnly(value) : '—';
}

export type { OrderStatus };
