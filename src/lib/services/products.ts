import 'server-only';
import type { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getSettings } from '@/lib/settings';
import { AppError } from '@/lib/errors';
import { notifyUsers, syncInventoryAlerts } from '@/lib/services/alerts';
import { TRANSACTION_TYPE_LABEL } from '@/lib/orders';
import type { productSchema, stockMovementSchema } from '@/lib/validations';
import {
  addDays,
  dayKey,
  formatDateOnly,
  formatNumber,
  getStockState,
  parseDayKey,
  todayUtc,
} from '@/lib/utils';
import type { SessionUser } from '@/lib/auth';
import type {
  CategoryDTO,
  ProductDTO,
  ProductDetailDTO,
  ProductTransactionDTO,
  SupplierDTO,
} from '@/types/stoqo';

export type ProductInput = z.infer<typeof productSchema>;
export type StockMovementInput = z.infer<typeof stockMovementSchema>;

type ProductWithRelations = Prisma.ProductGetPayload<{
  include: { category: true; supplier: true; inventory: true };
}>;

type TransactionWithUser = Prisma.StockTransactionGetPayload<{ include: { user: true } }>;

export function serializeProduct(
  product: ProductWithRelations,
  settings: { expiryWarningDays: number },
  today: Date = todayUtc()
): ProductDTO {
  const inventory = product.inventory;
  const quantity = inventory?.quantity ?? 0;
  const minStock = inventory?.minStock ?? 0;
  const maxStock = inventory?.maxStock ?? 0;
  const expiryDate = inventory?.expiryDate ?? null;
  const state = getStockState({
    quantity,
    minStock,
    maxStock,
    expiryDate,
    warningDays: settings.expiryWarningDays,
    today,
  });

  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    description: product.description,
    unit: product.unit,
    price: product.price,
    categoryId: product.categoryId,
    categoryName: product.category.name,
    supplierId: product.supplierId,
    supplierName: product.supplier.name,
    supplierLeadTime: product.supplier.leadTimeDays,
    quantity,
    minStock,
    maxStock,
    location: inventory?.location ?? 'Gudang Utama - Rak A1',
    expiryDate: expiryDate ? dayKey(expiryDate) : null,
    stockValue: quantity * product.price,
    status: state.status,
    expiryState: state.expiryState,
    daysToExpiry: state.daysToExpiry,
    isLow: state.isLow,
    isOverstock: state.isOverstock,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

export function serializeTransaction(txn: TransactionWithUser): ProductTransactionDTO {
  return {
    id: txn.id,
    type: txn.type,
    typeLabel: TRANSACTION_TYPE_LABEL[txn.type] ?? txn.type,
    quantity: txn.quantity,
    stockBefore: txn.stockBefore,
    stockAfter: txn.stockAfter,
    note: txn.note,
    reference: txn.reference,
    createdAt: txn.createdAt.toISOString(),
    userName: txn.user?.name ?? null,
  };
}

export interface ProductsPageData {
  products: ProductDTO[];
  categories: CategoryDTO[];
  suppliers: SupplierDTO[];
  settings: { expiryWarningDays: number; safetyStockBufferPercent: number };
}

export async function getProductsPageData(): Promise<ProductsPageData> {
  const today = todayUtc();
  const [products, categories, suppliers, settings] = await Promise.all([
    prisma.product.findMany({
      include: { category: true, supplier: true, inventory: true },
      orderBy: { name: 'asc' },
    }),
    prisma.category.findMany({
      include: { _count: { select: { products: true } } },
      orderBy: { name: 'asc' },
    }),
    prisma.supplier.findMany({
      include: { _count: { select: { products: true } } },
      orderBy: { name: 'asc' },
    }),
    getSettings(),
  ]);

  return {
    products: products.map((product) => serializeProduct(product, settings, today)),
    categories: categories.map((category) => ({
      id: category.id,
      name: category.name,
      description: category.description,
      productCount: category._count.products,
    })),
    suppliers: suppliers.map((supplier) => ({
      id: supplier.id,
      code: supplier.code,
      name: supplier.name,
      contactName: supplier.contactName,
      email: supplier.email,
      phone: supplier.phone,
      city: supplier.city,
      leadTimeDays: supplier.leadTimeDays,
      productCount: supplier._count.products,
    })),
    settings,
  };
}

export async function getProductDetailById(id: string): Promise<ProductDetailDTO | null> {
  const today = todayUtc();
  const [settings, product] = await Promise.all([
    getSettings(),
    prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        supplier: true,
        inventory: true,
        transactions: {
          include: { user: true },
          orderBy: { createdAt: 'desc' },
          take: 8,
        },
      },
    }),
  ]);
  if (!product) return null;

  const [sales7, sales30] = await Promise.all([
    prisma.sale.aggregate({
      where: { productId: id, date: { gte: addDays(today, -6), lte: today } },
      _sum: { quantity: true },
    }),
    prisma.sale.aggregate({
      where: { productId: id, date: { gte: addDays(today, -29), lte: today } },
      _sum: { quantity: true },
    }),
  ]);

  const base = serializeProduct(product, settings, today);
  const units7 = sales7._sum.quantity ?? 0;
  const units30 = sales30._sum.quantity ?? 0;

  return {
    ...base,
    recentTransactions: product.transactions.map(serializeTransaction),
    salesLast7: units7,
    salesLast30: units30,
    avgDailySales: Math.round((units30 / 30) * 10) / 10,
  };
}

function expiryToDate(value: string): Date {
  return parseDayKey(value);
}

async function assertCatalogRefs(
  tx: Prisma.TransactionClient,
  categoryId: string,
  supplierId: string
): Promise<void> {
  const [category, supplier] = await Promise.all([
    tx.category.findUnique({ where: { id: categoryId }, select: { id: true } }),
    tx.supplier.findUnique({ where: { id: supplierId }, select: { id: true } }),
  ]);
  const fields: Record<string, string> = {};
  if (!category) fields.categoryId = 'Kategori tidak ditemukan. Muat ulang halaman lalu coba lagi.';
  if (!supplier) fields.supplierId = 'Supplier tidak ditemukan. Muat ulang halaman lalu coba lagi.';
  if (Object.keys(fields).length > 0) {
    throw new AppError('Kategori atau supplier tidak valid.', 422, fields);
  }
}

export async function createProduct(
  input: ProductInput,
  user: SessionUser
): Promise<{ product: ProductDetailDTO; message: string }> {
  const result = await prisma.$transaction(async (tx) => {
    await assertCatalogRefs(tx, input.categoryId, input.supplierId);

    const duplicate = await tx.product.findUnique({ where: { sku: input.sku }, select: { id: true } });
    if (duplicate) {
      throw new AppError('Kode barang sudah digunakan.', 409, { sku: 'Kode barang sudah digunakan barang lain.' });
    }

    const product = await tx.product.create({
      data: {
        sku: input.sku,
        name: input.name,
        description: input.description ?? null,
        unit: input.unit,
        price: input.price,
        categoryId: input.categoryId,
        supplierId: input.supplierId,
        inventory: {
          create: {
            quantity: input.stock,
            minStock: input.minStock,
            maxStock: input.maxStock,
            location: input.location ?? 'Gudang Utama - Rak A1',
            expiryDate: expiryToDate(input.expiryDate),
          },
        },
      },
      include: { inventory: true },
    });

    let transactionId: string | null = null;
    if (input.stock > 0) {
      const txn = await tx.stockTransaction.create({
        data: {
          productId: product.id,
          userId: user.id,
          type: 'IN',
          quantity: input.stock,
          stockBefore: 0,
          stockAfter: input.stock,
          note: 'Stok awal saat barang ditambahkan',
        },
      });
      transactionId = txn.id;
    }

    return { productId: product.id, transactionId };
  });

  if (result.transactionId) {
    await notifyUsers({
      type: 'STOCK_CHANGE',
      severity: 'INFO',
      title: `Barang baru: ${input.name}`,
      message: `${input.name} ditambahkan dengan stok awal ${formatNumber(input.stock)} ${input.unit}.`,
      link: `/barang?produk=${result.productId}`,
      productId: result.productId,
      dedupeBase: `txn:${result.transactionId}`,
    });
  }
  await syncInventoryAlerts();

  const product = await getProductDetailById(result.productId);
  if (!product) throw new AppError('Barang gagal dimuat kembali.', 500);
  return { product, message: `${input.name} berhasil ditambahkan.` };
}

export async function updateProduct(
  id: string,
  input: ProductInput,
  user: SessionUser
): Promise<{ product: ProductDetailDTO; message: string }> {
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.product.findUnique({ where: { id }, include: { inventory: true } });
    if (!existing) throw new AppError('Barang tidak ditemukan.', 404);

    await assertCatalogRefs(tx, input.categoryId, input.supplierId);

    const duplicate = await tx.product.findFirst({
      where: { sku: input.sku, id: { not: id } },
      select: { id: true },
    });
    if (duplicate) {
      throw new AppError('Kode barang sudah digunakan.', 409, { sku: 'Kode barang sudah digunakan barang lain.' });
    }

    await tx.product.update({
      where: { id },
      data: {
        sku: input.sku,
        name: input.name,
        description: input.description ?? null,
        unit: input.unit,
        price: input.price,
        categoryId: input.categoryId,
        supplierId: input.supplierId,
      },
    });

    const before = existing.inventory?.quantity ?? 0;
    const inventoryData = {
      quantity: input.stock,
      minStock: input.minStock,
      maxStock: input.maxStock,
      location: input.location ?? existing.inventory?.location ?? 'Gudang Utama - Rak A1',
      expiryDate: expiryToDate(input.expiryDate),
    };

    if (existing.inventory) {
      await tx.inventory.update({ where: { productId: id }, data: inventoryData });
    } else {
      await tx.inventory.create({ data: { productId: id, ...inventoryData } });
    }

    let transactionId: string | null = null;
    let delta = 0;
    if (input.stock !== before) {
      delta = input.stock - before;
      const txn = await tx.stockTransaction.create({
        data: {
          productId: id,
          userId: user.id,
          type: 'ADJUSTMENT',
          quantity: delta,
          stockBefore: before,
          stockAfter: input.stock,
          note: `Jumlah stok diperbarui saat mengedit data barang oleh ${user.name}`,
        },
      });
      transactionId = txn.id;
    }

    return { productId: id, transactionId, before, after: input.stock, delta };
  });

  if (result.transactionId) {
    await notifyUsers({
      type: 'STOCK_CHANGE',
      severity: 'INFO',
      title: `Stok ${input.name} disesuaikan`,
      message: `Jumlah stok diubah dari ${formatNumber(result.before)} menjadi ${formatNumber(result.after)} ${input.unit} saat data barang diperbarui.`,
      link: `/barang?produk=${id}`,
      productId: id,
      dedupeBase: `txn:${result.transactionId}`,
    });
  }
  await syncInventoryAlerts();

  const product = await getProductDetailById(id);
  if (!product) throw new AppError('Barang gagal dimuat kembali.', 500);
  return { product, message: `${input.name} berhasil diperbarui.` };
}

export async function deleteProduct(id: string): Promise<{ message: string }> {
  const existing = await prisma.product.findUnique({ where: { id }, select: { name: true } });
  if (!existing) throw new AppError('Barang tidak ditemukan.', 404);
  await prisma.product.delete({ where: { id } });
  await syncInventoryAlerts();
  return { message: `${existing.name} telah dihapus dari daftar barang.` };
}

export async function adjustStock(
  productId: string,
  input: StockMovementInput,
  user: SessionUser
): Promise<{ product: ProductDetailDTO; message: string }> {
  const settings = await getSettings();
  const today = todayUtc();

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.product.findUnique({
      where: { id: productId },
      include: { inventory: true },
    });
    if (!existing || !existing.inventory) throw new AppError('Barang atau data stoknya tidak ditemukan.', 404);

    const before = existing.inventory.quantity;
    let after = before;
    let type: 'IN' | 'OUT' | 'SALE' | 'ADJUSTMENT' = 'ADJUSTMENT';
    let signedQty = 0;
    let note = input.note?.trim() || '';
    let reference = input.reference?.trim() || null;
    let toastMessage = '';

    if (input.mode === 'IN') {
      signedQty = input.quantity ?? 0;
      after = before + signedQty;
      type = 'IN';
      if (!note) note = 'Barang masuk ke gudang';
      toastMessage = `${formatNumber(signedQty)} ${existing.unit} ${existing.name} dicatat masuk. Stok kini ${formatNumber(after)} ${existing.unit}.`;
    } else if (input.mode === 'OUT') {
      const qty = input.quantity ?? 0;
      if (qty > before) {
        throw new AppError('Jumlah barang keluar melebihi stok yang tersedia.', 422, {
          quantity: `Stok tersedia hanya ${formatNumber(before)} ${existing.unit}.`,
        });
      }
      signedQty = -qty;
      after = before - qty;
      type = 'OUT';
      if (!note) note = 'Barang keluar dari gudang';
      toastMessage = `${formatNumber(qty)} ${existing.unit} ${existing.name} dicatat keluar. Stok kini ${formatNumber(after)} ${existing.unit}.`;
    } else if (input.mode === 'SALE') {
      const qty = input.quantity ?? 0;
      if (qty > before) {
        throw new AppError('Stok tidak mencukupi untuk mencatat penjualan ini.', 422, {
          quantity: `Stok tersedia hanya ${formatNumber(before)} ${existing.unit}.`,
        });
      }
      signedQty = -qty;
      after = before - qty;
      type = 'SALE';
      if (!note) note = 'Penjualan harian';
      reference = reference ?? 'Penjualan toko';
      await tx.sale.upsert({
        where: { productId_date: { productId, date: today } },
        create: { productId, date: today, quantity: qty, revenue: qty * existing.price },
        update: { quantity: { increment: qty }, revenue: { increment: qty * existing.price } },
      });
      toastMessage = `Penjualan ${formatNumber(qty)} ${existing.unit} ${existing.name} tercatat. Stok kini ${formatNumber(after)} ${existing.unit}.`;
    } else {
      const target = input.newStock ?? before;
      if (target === before) {
        throw new AppError('Stok baru sama dengan stok saat ini.', 422, {
          newStock: 'Masukkan jumlah yang berbeda dari stok saat ini.',
        });
      }
      if (!note) {
        throw new AppError('Tuliskan alasan penyesuaian stok.', 422, { note: 'Alasan penyesuaian wajib diisi.' });
      }
      signedQty = target - before;
      after = target;
      type = 'ADJUSTMENT';
      toastMessage = `Stok ${existing.name} disesuaikan dari ${formatNumber(before)} menjadi ${formatNumber(after)} ${existing.unit}.`;
    }

    const beforeState = getStockState({
      quantity: before,
      minStock: existing.inventory.minStock,
      maxStock: existing.inventory.maxStock,
      expiryDate: existing.inventory.expiryDate,
      warningDays: settings.expiryWarningDays,
      today,
    });

    await tx.inventory.update({ where: { productId }, data: { quantity: after } });

    const afterState = getStockState({
      quantity: after,
      minStock: existing.inventory.minStock,
      maxStock: existing.inventory.maxStock,
      expiryDate: existing.inventory.expiryDate,
      warningDays: settings.expiryWarningDays,
      today,
    });

    const txn = await tx.stockTransaction.create({
      data: {
        productId,
        userId: user.id,
        type,
        quantity: signedQty,
        stockBefore: before,
        stockAfter: after,
        note,
        reference,
      },
    });

    if (after === 0 && before > 0) {
      await tx.stockoutEvent.create({
        data: {
          productId,
          occurredAt: new Date(),
          note: `Stok habis setelah ${TRANSACTION_TYPE_LABEL[type].toLowerCase()}`,
        },
      });
    }

    return {
      transactionId: txn.id,
      type,
      signedQty,
      note,
      before,
      after,
      toastMessage,
      productName: existing.name,
      unit: existing.unit,
      beforeStatus: beforeState.status,
      afterStatus: afterState.status,
    };
  });

  const link = `/barang?produk=${productId}`;
  const quantityText = `${formatNumber(Math.abs(result.signedQty))} ${result.unit}`;
  const changeText = `Stok berubah dari ${formatNumber(result.before)} menjadi ${formatNumber(result.after)} ${result.unit}.`;

  if (result.type === 'SALE') {
    await notifyUsers({
      type: 'SALE',
      severity: 'INFO',
      title: `Penjualan ${result.productName} tercatat`,
      message: `${quantityText} terjual. ${changeText}`,
      link,
      productId,
      dedupeBase: `txn:${result.transactionId}`,
    });
  } else if (result.type === 'IN') {
    const recovered = result.beforeStatus !== 'AMAN' && result.afterStatus === 'AMAN';
    await notifyUsers({
      type: 'STOCK_CHANGE',
      severity: recovered ? 'SUCCESS' : 'INFO',
      title: recovered ? `Stok ${result.productName} kembali aman` : `Barang masuk: ${result.productName}`,
      message: `${quantityText} masuk ke gudang. ${changeText}${result.note ? ` Catatan: ${result.note}.` : ''}`,
      link,
      productId,
      dedupeBase: `txn:${result.transactionId}`,
    });
  } else if (result.type === 'OUT') {
    await notifyUsers({
      type: 'STOCK_CHANGE',
      severity: result.after === 0 ? 'WARNING' : 'INFO',
      title: `Barang keluar: ${result.productName}`,
      message: `${quantityText} dikeluarkan dari gudang. ${changeText}${result.note ? ` Catatan: ${result.note}.` : ''}`,
      link,
      productId,
      dedupeBase: `txn:${result.transactionId}`,
    });
  } else {
    await notifyUsers({
      type: 'STOCK_CHANGE',
      severity: 'INFO',
      title: `Stok ${result.productName} disesuaikan`,
      message: `Stok diubah dari ${formatNumber(result.before)} menjadi ${formatNumber(result.after)} ${result.unit}. Alasan: ${result.note ?? 'penyesuaian stok'}.`,
      link,
      productId,
      dedupeBase: `txn:${result.transactionId}`,
    });
  }

  await syncInventoryAlerts();

  const product = await getProductDetailById(productId);
  if (!product) throw new AppError('Barang gagal dimuat kembali.', 500);
  return { product, message: result.toastMessage };
}

/** Ringkasan untuk laporan cepat di halaman detail: total nilai persediaan. */
export async function getInventoryValuation(): Promise<number> {
  const items = await prisma.product.findMany({
    select: { price: true, inventory: { select: { quantity: true } } },
  });
  return items.reduce((sum, item) => sum + item.price * (item.inventory?.quantity ?? 0), 0);
}

/** Format tanggal kedaluwarsa yang aman untuk pesan. */
export function formatExpiry(date: Date | null): string {
  return date ? formatDateOnly(date, { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
}
