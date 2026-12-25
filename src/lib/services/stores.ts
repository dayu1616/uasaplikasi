import 'server-only';
import { prisma } from '@/lib/prisma';
import { getSettings } from '@/lib/settings';
import { dayKey, getStockState, todayUtc } from '@/lib/utils';
import type { StoreComparisonRowDTO, StoreDTO, StoresPageData, StoreStockRowDTO } from '@/types/stoqo';

/**
 * Persediaan multi-gerai (data simulasi).
 *
 * Sebaran stok tiap gerai tersimpan di tabel StoreStock. Agar total seluruh gerai selalu
 * sama dengan total persediaan di Data Barang, selisih antara stok tercatat dan jumlah
 * stok gerai (mis. setelah barang masuk/keluar atau pesanan diterima) dibebankan ke gerai
 * utama sebagai penyesuaian otomatis.
 */
export async function getStoresPageData(): Promise<StoresPageData> {
  const today = todayUtc();
  const [settings, storesRaw, productsRaw, storeStocks] = await Promise.all([
    getSettings(),
    prisma.store.findMany({ orderBy: [{ isMain: 'desc' }, { name: 'asc' }] }),
    prisma.product.findMany({
      include: { category: true, inventory: true },
      orderBy: { name: 'asc' },
    }),
    prisma.storeStock.findMany(),
  ]);

  const stores = storesRaw.map((store) => ({
    id: store.id,
    code: store.code,
    name: store.name,
    city: store.city,
    address: store.address,
    type: store.type,
    isMain: store.isMain,
  }));
  const mainStore = stores.find((store) => store.isMain) ?? stores[0] ?? null;

  // Peta productId → storeId → { quantity, minStock }.
  const stockMap = new Map<string, Map<string, { quantity: number; minStock: number }>>();
  for (const row of storeStocks) {
    let byStore = stockMap.get(row.productId);
    if (!byStore) {
      byStore = new Map();
      stockMap.set(row.productId, byStore);
    }
    byStore.set(row.storeId, { quantity: row.quantity, minStock: row.minStock });
  }

  interface ProductAllocation {
    productId: string;
    sku: string;
    name: string;
    categoryName: string;
    unit: string;
    price: number;
    totalQuantity: number;
    minStock: number;
    maxStock: number;
    expiryDate: Date | null;
    /** Jumlah per gerai setelah penyesuaian gerai utama. */
    quantities: Map<string, number>;
    minByStore: Map<string, number>;
    maxByStore: Map<string, number>;
  }

  const allocations: ProductAllocation[] = productsRaw.map((product) => {
    const totalQuantity = Math.max(0, product.inventory?.quantity ?? 0);
    const minStock = product.inventory?.minStock ?? 0;
    const maxStock = product.inventory?.maxStock ?? 0;
    const expiryDate = product.inventory?.expiryDate ?? null;
    const rows = stockMap.get(product.id) ?? new Map<string, { quantity: number; minStock: number }>();

    const quantities = new Map<string, number>();
    const minByStore = new Map<string, number>();
    const maxByStore = new Map<string, number>();
    let allocated = 0;

    for (const store of stores) {
      const row = rows.get(store.id);
      const quantity = Math.max(0, row?.quantity ?? 0);
      allocated += quantity;
      quantities.set(store.id, quantity);
      const storeMin = row?.minStock ?? Math.max(1, Math.round(minStock / Math.max(1, stores.length)));
      minByStore.set(store.id, storeMin);
      const capacityShare = minStock > 0 ? Math.min(1, storeMin / minStock) : 1 / Math.max(1, stores.length);
      maxByStore.set(store.id, Math.max(0, Math.round(maxStock * capacityShare)));
    }

    // Selisih stok tercatat dibebankan ke gerai utama agar total selalu cocok dengan Data Barang.
    if (mainStore) {
      const delta = totalQuantity - allocated;
      if (delta !== 0) {
        const current = quantities.get(mainStore.id) ?? 0;
        quantities.set(mainStore.id, Math.max(0, current + delta));
      }
    }

    return {
      productId: product.id,
      sku: product.sku,
      name: product.name,
      categoryName: product.category.name,
      unit: product.unit,
      price: product.price,
      totalQuantity,
      minStock,
      maxStock,
      expiryDate,
      quantities,
      minByStore,
      maxByStore,
    };
  });

  const storeDtos: StoreDTO[] = stores.map((store) => {
    const stocks: StoreStockRowDTO[] = allocations.map((allocation) => {
      const quantity = allocation.quantities.get(store.id) ?? 0;
      const minStock = allocation.minByStore.get(store.id) ?? 0;
      const maxStock = allocation.maxByStore.get(store.id) ?? 0;
      const state = getStockState({
        quantity,
        minStock,
        maxStock,
        expiryDate: allocation.expiryDate,
        warningDays: settings.expiryWarningDays,
        today,
      });
      return {
        productId: allocation.productId,
        sku: allocation.sku,
        name: allocation.name,
        categoryName: allocation.categoryName,
        unit: allocation.unit,
        price: allocation.price,
        quantity,
        minStock,
        maxStock,
        stockValue: quantity * allocation.price,
        status: state.status,
      };
    });

    return {
      ...store,
      totalUnits: stocks.reduce((sum, row) => sum + row.quantity, 0),
      skuCount: stocks.filter((row) => row.quantity > 0).length,
      lowStockCount: stocks.filter((row) => row.status === 'HAMPIR_HABIS' || row.status === 'HABIS').length,
      outOfStockCount: stocks.filter((row) => row.status === 'HABIS').length,
      stockValue: stocks.reduce((sum, row) => sum + row.stockValue, 0),
      stocks,
    };
  });

  const comparison: StoreComparisonRowDTO[] = allocations.map((allocation) => {
    const quantities: Record<string, number> = {};
    for (const store of stores) quantities[store.id] = allocation.quantities.get(store.id) ?? 0;
    return {
      productId: allocation.productId,
      sku: allocation.sku,
      name: allocation.name,
      categoryName: allocation.categoryName,
      unit: allocation.unit,
      quantities,
      total: stores.reduce((sum, store) => sum + (quantities[store.id] ?? 0), 0),
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    generatedDateKey: dayKey(today),
    stores: storeDtos,
    comparison,
    totalInventory: productsRaw.reduce((sum, product) => sum + Math.max(0, product.inventory?.quantity ?? 0), 0),
    totalProducts: productsRaw.length,
  };
}
