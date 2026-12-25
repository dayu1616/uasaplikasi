import {
  NotificationSeverity,
  NotificationType,
  OrderStatus,
  PrismaClient,
  Role,
  TransactionType,
} from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const DAY_MS = 86_400_000;
const today = new Date();
const todayUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function compactDate(date: Date): string {
  return dayKey(date).replace(/-/g, '');
}

function atTime(date: Date, hours: number, minutes = 0): Date {
  const d = new Date(date.getTime());
  d.setUTCHours(hours, minutes, 0, 0);
  return d;
}

/** Pengacak deterministik (mulberry32) agar data contoh selalu sama. */
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const USERS: {
  username: string;
  name: string;
  email: string;
  password: string;
  role: Role;
}[] = [
  { username: 'admin', name: 'Rina Kartika', email: 'admin@stoqo.id', password: 'admin123', role: 'ADMIN' },
  { username: 'manajer', name: 'Budi Santoso', email: 'manajer@stoqo.id', password: 'manajer123', role: 'MANAGER' },
  { username: 'gudang', name: 'Agus Pratama', email: 'gudang@stoqo.id', password: 'gudang123', role: 'WAREHOUSE' },
  { username: 'pengadaan', name: 'Sari Wulandari', email: 'pengadaan@stoqo.id', password: 'pengadaan123', role: 'PURCHASING' },
] as const;

const CATEGORIES: { name: string; description: string }[] = [
  { name: 'Minuman', description: 'Air mineral, teh siap minum, kopi, dan minuman berkarbonasi.' },
  { name: 'Makanan Pokok', description: 'Beras, minyak goreng, gula, tepung, telur, dan mi instan.' },
  { name: 'Produk Segar', description: 'Susu UHT, roti tawar, yogurt, keju, dan mentega dengan masa simpan pendek.' },
  { name: 'Makanan Ringan', description: 'Keripik, biskuit, cokelat, dan camilan kemasan.' },
  { name: 'Kebutuhan Rumah Tangga', description: 'Tisu, sabun, deterjen, sampo, dan kebutuhan harian lainnya.' },
];

const SUPPLIERS: {
  code: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  city: string;
  leadTimeDays: number;
}[] = [
  { code: 'SUP-TIRTA', name: 'PT Tirta Sejahtera', contactName: 'Dewi Lestari', email: 'pesanan@tirtasejahtera.co.id', phone: '021-5550-1101', city: 'Bekasi', leadTimeDays: 2 },
  { code: 'SUP-PANGAN', name: 'PT Sumber Pangan Nusantara', contactName: 'Hendra Wijaya', email: 'sales@sumberpangan.co.id', phone: '021-5550-2202', city: 'Jakarta Timur', leadTimeDays: 4 },
  { code: 'SUP-DAIRY', name: 'PT Segar Prima Dairy', contactName: 'Maya Anggraini', email: 'order@segarprima.co.id', phone: '022-5550-3303', city: 'Bandung', leadTimeDays: 3 },
  { code: 'SUP-ROTI', name: 'CV Roti Makmur Sentosa', contactName: 'Rudi Hartono', email: 'produksi@rotimakmur.co.id', phone: '021-5550-4404', city: 'Tangerang', leadTimeDays: 1 },
  { code: 'SUP-CAMILAN', name: 'PT Camilan Nusantara', contactName: 'Fitri Handayani', email: 'pesanan@camilannusantara.co.id', phone: '021-5550-5505', city: 'Depok', leadTimeDays: 3 },
  { code: 'SUP-BERSIH', name: 'PT Bersih Sentosa', contactName: 'Yusuf Maulana', email: 'sales@bersihsentosa.co.id', phone: '021-5550-6606', city: 'Bogor', leadTimeDays: 5 },
];

/**
 * Gerai Carrefour (data simulasi). Bobot dipakai untuk membagi total stok tiap produk
 * ke seluruh gerai; jumlahnya selalu sama persis dengan total persediaan.
 */
const STORES: {
  code: string;
  name: string;
  city: string;
  address: string;
  type: string;
  isMain: boolean;
  weight: number;
}[] = [
  { code: 'CRF-CP', name: 'Carrefour Central Park', city: 'Jakarta Barat', address: 'Mal Central Park, Jl. Letjen S. Parman, Jakarta Barat', type: 'Supermarket', isMain: true, weight: 0.3 },
  { code: 'CRF-TM', name: 'Carrefour Taman Mini', city: 'Jakarta Timur', address: 'Taman Mini Indonesia Indah, Jl. Raya TMII, Jakarta Timur', type: 'Supermarket', isMain: false, weight: 0.18 },
  { code: 'CRF-BSD', name: 'Carrefour BSD City', city: 'Tangerang Selatan', address: 'QBig BSD City, Jl. BSD Raya Utama, Tangerang Selatan', type: 'Hypermarket', isMain: false, weight: 0.26 },
  { code: 'CRF-PVJ', name: 'Carrefour Paris Van Java', city: 'Bandung', address: 'Paris Van Java Resort Lifestyle, Jl. Sukajadi, Bandung', type: 'Supermarket', isMain: false, weight: 0.14 },
  { code: 'CRF-PKW', name: 'Carrefour Pakuwon Mall', city: 'Surabaya', address: 'Pakuwon Mall, Jl. Raya Puncak Indah, Surabaya', type: 'Hypermarket', isMain: false, weight: 0.12 },
];

interface ProductSeed {
  sku: string;
  name: string;
  category: string;
  supplier: string;
  unit: string;
  price: number;
  description: string;
  /** Rata-rata permintaan harian dasar (unit/hari). 0 = belum ada riwayat penjualan. */
  base: number;
  /** Tren relatif dari awal periode ke akhir periode (0.2 = naik 20%). */
  trend: number;
  stock: number;
  minStock: number;
  maxStock: number;
  /** Selisih hari dari hari ini; negatif berarti sudah kedaluwarsa. */
  expiryOffset: number;
  location: string;
}

const PRODUCTS: ProductSeed[] = [
  // Minuman
  { sku: 'AIR-600', name: 'Air Mineral 600 ml', category: 'Minuman', supplier: 'SUP-TIRTA', unit: 'botol', price: 4500, description: 'Air mineral dalam kemasan botol 600 ml.', base: 22, trend: 0.08, stock: 240, minStock: 100, maxStock: 600, expiryOffset: 240, location: 'Gudang Utama - Rak A1' },
  { sku: 'TEH-350', name: 'Teh Botol Melati 350 ml', category: 'Minuman', supplier: 'SUP-TIRTA', unit: 'botol', price: 5500, description: 'Teh siap minum rasa melati dalam botol 350 ml.', base: 15, trend: 0.04, stock: 42, minStock: 60, maxStock: 360, expiryOffset: 150, location: 'Gudang Utama - Rak A1' },
  { sku: 'KOPI-200', name: 'Kopi Susu Botol 200 ml', category: 'Minuman', supplier: 'SUP-TIRTA', unit: 'botol', price: 7500, description: 'Kopi susu siap minum dalam botol 200 ml.', base: 9, trend: 0.15, stock: 95, minStock: 40, maxStock: 240, expiryOffset: 18, location: 'Gudang Utama - Rak A2' },
  { sku: 'SODA-250', name: 'Minuman Berkarbonasi 250 ml', category: 'Minuman', supplier: 'SUP-TIRTA', unit: 'kaleng', price: 6500, description: 'Minuman berkarbonasi rasa jeruk nipis 250 ml.', base: 4, trend: -0.12, stock: 168, minStock: 20, maxStock: 150, expiryOffset: 180, location: 'Gudang Utama - Rak A2' },

  // Makanan Pokok
  { sku: 'BERAS-5', name: 'Beras Premium 5 kg', category: 'Makanan Pokok', supplier: 'SUP-PANGAN', unit: 'karung', price: 78000, description: 'Beras putih premium kemasan 5 kg.', base: 5, trend: 0.05, stock: 58, minStock: 20, maxStock: 120, expiryOffset: 365, location: 'Gudang Utama - Pallet B1' },
  { sku: 'MINYAK-2', name: 'Minyak Goreng 2 L', category: 'Makanan Pokok', supplier: 'SUP-PANGAN', unit: 'pouch', price: 36000, description: 'Minyak goreng sawit kemasan pouch 2 liter.', base: 11, trend: 0.06, stock: 0, minStock: 40, maxStock: 240, expiryOffset: 200, location: 'Gudang Utama - Pallet B1' },
  { sku: 'GULA-1', name: 'Gula Pasir 1 kg', category: 'Makanan Pokok', supplier: 'SUP-PANGAN', unit: 'pack', price: 17500, description: 'Gula pasir putih kemasan 1 kg.', base: 8, trend: 0.03, stock: 27, minStock: 36, maxStock: 200, expiryOffset: 300, location: 'Gudang Utama - Pallet B2' },
  { sku: 'TEPUNG-1', name: 'Tepung Serbaguna 1 kg', category: 'Makanan Pokok', supplier: 'SUP-PANGAN', unit: 'pack', price: 13500, description: 'Tepung terigu serbaguna kemasan 1 kg.', base: 6, trend: 0.02, stock: 72, minStock: 30, maxStock: 160, expiryOffset: 240, location: 'Gudang Utama - Pallet B2' },
  { sku: 'TELUR-1', name: 'Telur Ayam Negeri 1 kg', category: 'Makanan Pokok', supplier: 'SUP-PANGAN', unit: 'pack', price: 29000, description: 'Telur ayam negeri segar kemasan 1 kg (sekitar 16 butir).', base: 12, trend: 0.05, stock: 86, minStock: 48, maxStock: 240, expiryOffset: 10, location: 'Ruang Pendingin - Rak C1' },
  { sku: 'MIE-85', name: 'Mi Instan Goreng 85 g', category: 'Makanan Pokok', supplier: 'SUP-PANGAN', unit: 'bungkus', price: 3500, description: 'Mi instan goreng kemasan 85 g.', base: 20, trend: -0.15, stock: 760, minStock: 150, maxStock: 720, expiryOffset: 100, location: 'Gudang Utama - Pallet B3' },

  // Produk Segar
  { sku: 'SUSU-1L', name: 'Susu UHT Full Cream 1 L', category: 'Produk Segar', supplier: 'SUP-DAIRY', unit: 'kotak', price: 19500, description: 'Susu sapi UHT full cream kemasan 1 liter.', base: 13, trend: 0.12, stock: 38, minStock: 60, maxStock: 300, expiryOffset: 12, location: 'Ruang Pendingin - Rak C1' },
  { sku: 'ROTI-TW', name: 'Roti Tawar Gandum', category: 'Produk Segar', supplier: 'SUP-ROTI', unit: 'bungkus', price: 16000, description: 'Roti tawar gandum utuh tanpa pengawet.', base: 8, trend: 0.04, stock: 20, minStock: 24, maxStock: 120, expiryOffset: 2, location: 'Rak Roti Harian - D1' },
  { sku: 'YOGURT-200', name: 'Yogurt Stroberi 200 g', category: 'Produk Segar', supplier: 'SUP-DAIRY', unit: 'cup', price: 12500, description: 'Yogurt rendah lemak rasa stroberi kemasan 200 g.', base: 5, trend: 0.02, stock: 41, minStock: 24, maxStock: 100, expiryOffset: -3, location: 'Ruang Pendingin - Rak C2' },
  { sku: 'KEJU-170', name: 'Keju Cheddar 170 g', category: 'Produk Segar', supplier: 'SUP-DAIRY', unit: 'pack', price: 24000, description: 'Keju cheddar olahan kemasan 170 g.', base: 4, trend: 0.06, stock: 34, minStock: 18, maxStock: 90, expiryOffset: 45, location: 'Ruang Pendingin - Rak C2' },
  { sku: 'MENTEGA-200', name: 'Mentega Tawar 200 g', category: 'Produk Segar', supplier: 'SUP-DAIRY', unit: 'pack', price: 21000, description: 'Mentega tawar (unsalted butter) kemasan 200 g.', base: 3, trend: 0.03, stock: 56, minStock: 15, maxStock: 72, expiryOffset: 70, location: 'Ruang Pendingin - Rak C2' },

  // Makanan Ringan
  { sku: 'KERIPIK-68', name: 'Keripik Kentang 68 g', category: 'Makanan Ringan', supplier: 'SUP-CAMILAN', unit: 'bungkus', price: 11500, description: 'Keripik kentang rasa original kemasan 68 g.', base: 18, trend: 0.2, stock: 130, minStock: 72, maxStock: 420, expiryOffset: 120, location: 'Gudang Utama - Rak E1' },
  { sku: 'BISKUIT-120', name: 'Biskuit Cokelat 120 g', category: 'Makanan Ringan', supplier: 'SUP-CAMILAN', unit: 'bungkus', price: 9500, description: 'Biskuit berlapis krim cokelat kemasan 120 g.', base: 14, trend: 0.05, stock: 210, minStock: 60, maxStock: 360, expiryOffset: 35, location: 'Gudang Utama - Rak E1' },
  { sku: 'COKLAT-60', name: 'Cokelat Batang 60 g', category: 'Makanan Ringan', supplier: 'SUP-CAMILAN', unit: 'batang', price: 13000, description: 'Cokelat batang susu kemasan 60 g.', base: 10, trend: 0.08, stock: 88, minStock: 48, maxStock: 240, expiryOffset: 160, location: 'Gudang Utama - Rak E2' },

  // Kebutuhan Rumah Tangga
  { sku: 'TISU-250', name: 'Tisu Wajah 250 lembar', category: 'Kebutuhan Rumah Tangga', supplier: 'SUP-BERSIH', unit: 'pack', price: 14500, description: 'Tisu wajah lembut isi 250 lembar per pack.', base: 8, trend: 0.04, stock: 68, minStock: 36, maxStock: 200, expiryOffset: 400, location: 'Gudang Utama - Rak F1' },
  { sku: 'SABUN-800', name: 'Sabun Cuci Piring 800 ml', category: 'Kebutuhan Rumah Tangga', supplier: 'SUP-BERSIH', unit: 'botol', price: 18500, description: 'Sabun cuci piring cair kemasan botol 800 ml.', base: 7, trend: 0.03, stock: 44, minStock: 30, maxStock: 180, expiryOffset: 330, location: 'Gudang Utama - Rak F1' },
  { sku: 'DETERGEN-1', name: 'Deterjen Bubuk 1 kg', category: 'Kebutuhan Rumah Tangga', supplier: 'SUP-BERSIH', unit: 'pack', price: 27000, description: 'Deterjen bubuk pembersih noda kemasan 1 kg.', base: 5, trend: 0.07, stock: 16, minStock: 24, maxStock: 140, expiryOffset: 280, location: 'Gudang Utama - Rak F2' },
  { sku: 'SHAMPO-170', name: 'Shampo Anti Ketombe 170 ml', category: 'Kebutuhan Rumah Tangga', supplier: 'SUP-BERSIH', unit: 'botol', price: 32000, description: 'Shampo anti ketombe kemasan botol 170 ml.', base: 3, trend: 0.02, stock: 26, minStock: 12, maxStock: 72, expiryOffset: 500, location: 'Gudang Utama - Rak F2' },
  { sku: 'SEREAL-250', name: 'Sereal Sarapan 250 g', category: 'Makanan Pokok', supplier: 'SUP-PANGAN', unit: 'kotak', price: 22000, description: 'Sereal jagung sarapan kemasan 250 g. Barang baru, belum ada riwayat penjualan.', base: 0, trend: 0, stock: 8, minStock: 20, maxStock: 80, expiryOffset: 180, location: 'Gudang Utama - Pallet B3' },
  { sku: 'GARAM-500', name: 'Garam Beryodium 500 g', category: 'Makanan Pokok', supplier: 'SUP-PANGAN', unit: 'pack', price: 4000, description: 'Garam konsumsi beryodium kemasan 500 g. Barang baru, belum ada riwayat penjualan.', base: 0, trend: 0, stock: 22, minStock: 12, maxStock: 60, expiryOffset: 420, location: 'Gudang Utama - Pallet B2' },
];

// Faktor musiman hari dalam minggu (Minggu = 0 ... Sabtu = 6).
const WEEKDAY_FACTOR = [1.16, 0.9, 0.93, 0.95, 0.98, 1.08, 1.22];
const SALES_DAYS = 90;

async function main() {
  console.log('Menghapus data lama...');
  await prisma.storeStock.deleteMany();
  await prisma.store.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.stockoutEvent.deleteMany();
  await prisma.stockTransaction.deleteMany();
  await prisma.sale.deleteMany();
  await prisma.purchaseOrder.deleteMany();
  await prisma.inventory.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.user.deleteMany();
  await prisma.appSetting.deleteMany();

  /* --------------------------------- Pengguna -------------------------------- */
  console.log('Membuat pengguna...');
  const users = new Map<string, { id: string; name: string; role: Role }>();
  for (const user of USERS) {
    const created = await prisma.user.create({
      data: {
        username: user.username,
        name: user.name,
        email: user.email,
        role: user.role,
        passwordHash: await bcrypt.hash(user.password, 10),
      },
    });
    users.set(user.role, { id: created.id, name: created.name, role: created.role });
  }
  const admin = users.get('ADMIN')!;
  const manager = users.get('MANAGER')!;
  const warehouse = users.get('WAREHOUSE')!;
  const purchasing = users.get('PURCHASING')!;

  /* --------------------------------- Kategori -------------------------------- */
  const categories = new Map<string, string>();
  for (const category of CATEGORIES) {
    const created = await prisma.category.create({ data: category });
    categories.set(created.name, created.id);
  }

  /* --------------------------------- Supplier -------------------------------- */
  const suppliers = new Map<string, string>();
  for (const supplier of SUPPLIERS) {
    const created = await prisma.supplier.create({ data: supplier });
    suppliers.set(created.code, created.id);
  }

  /* --------------------------------- Pengaturan ------------------------------- */
  await prisma.appSetting.createMany({
    data: [
      { key: 'expiryWarningDays', value: '30' },
      { key: 'safetyStockBufferPercent', value: '10' },
    ],
  });

  /* ----------------------------- Produk & Inventaris -------------------------- */
  console.log('Membuat produk & inventaris...');
  const productRecords: { id: string; seed: ProductSeed; index: number }[] = [];
  for (let index = 0; index < PRODUCTS.length; index += 1) {
    const seed = PRODUCTS[index];
    const created = await prisma.product.create({
      data: {
        sku: seed.sku,
        name: seed.name,
        description: seed.description,
        unit: seed.unit,
        price: seed.price,
        categoryId: categories.get(seed.category)!,
        supplierId: suppliers.get(seed.supplier)!,
        inventory: {
          create: {
            quantity: seed.stock,
            minStock: seed.minStock,
            maxStock: seed.maxStock,
            location: seed.location,
            expiryDate: addDays(todayUtc, seed.expiryOffset),
          },
        },
      },
    });
    productRecords.push({ id: created.id, seed, index });
  }

  /* --------------------- Gerai & sebaran stok (data simulasi) ----------------- */
  console.log('Membuat gerai & sebaran stok simulasi...');
  const storeRecords: { id: string; code: string; weight: number }[] = [];
  for (const store of STORES) {
    const created = await prisma.store.create({
      data: {
        code: store.code,
        name: store.name,
        city: store.city,
        address: store.address,
        type: store.type,
        isMain: store.isMain,
      },
    });
    storeRecords.push({ id: created.id, code: store.code, weight: store.weight });
  }
  const storeStockRows: { storeId: string; productId: string; quantity: number; minStock: number }[] = [];
  for (const record of productRecords) {
    const total = record.seed.stock;
    const raw = storeRecords.map((store) => total * store.weight);
    const allocated = raw.map((value) => Math.floor(value));
    const remainder = total - allocated.reduce((sum, value) => sum + value, 0);
    const order = raw
      .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
      .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
    for (let k = 0; k < remainder; k += 1) allocated[order[k % order.length].index] += 1;
    storeRecords.forEach((store, index) => {
      storeStockRows.push({
        storeId: store.id,
        productId: record.id,
        quantity: allocated[index],
        minStock: Math.max(1, Math.round(record.seed.minStock * store.weight)),
      });
    });
  }
  await prisma.storeStock.createMany({ data: storeStockRows });

  /* ------------------------------ Riwayat penjualan --------------------------- */
  console.log('Membuat riwayat penjualan 90 hari...');
  const salesBySku = new Map<string, Map<number, number>>();
  const saleRows: { productId: string; date: Date; quantity: number; revenue: number }[] = [];

  for (const record of productRecords) {
    const { seed, index, id } = record;
    const daySales = new Map<number, number>();
    salesBySku.set(seed.sku, daySales);
    if (seed.base <= 0) continue;

    const rng = createRng(1000 + index * 97);
    for (let offset = -(SALES_DAYS - 1); offset <= 0; offset += 1) {
      const date = addDays(todayUtc, offset);
      const position = (offset + (SALES_DAYS - 1)) / (SALES_DAYS - 1); // 0 (awal) .. 1 (hari ini)
      const trendFactor = 1 + seed.trend * (position * 2 - 1);
      const noise = 0.84 + rng() * 0.32;
      let qty = Math.round(seed.base * WEEKDAY_FACTOR[date.getUTCDay()] * trendFactor * noise);
      if (offset === 0) qty = Math.max(1, qty);
      if (qty <= 0) continue;
      daySales.set(offset, qty);
      saleRows.push({ productId: id, date, quantity: qty, revenue: qty * seed.price });
    }
  }

  for (let i = 0; i < saleRows.length; i += 500) {
    await prisma.sale.createMany({ data: saleRows.slice(i, i + 500) });
  }

  /* --------------------------- Pesanan pembelian contoh ----------------------- */
  console.log('Membuat pesanan pembelian...');
  const productBySku = new Map(productRecords.map((record) => [record.seed.sku, record]));
  const supplierIdByCode = (code: string) => suppliers.get(code)!;
  const daysAgo = (days: number, hours: number, minutes = 0) => {
    const d = atTime(addDays(todayUtc, -days), hours, minutes);
    if (d.getTime() > Date.now()) return new Date(Date.now() - 60_000);
    return d;
  };

  const orderSeed = [
    {
      key: 'minyak',
      orderNumber: `PO-${compactDate(addDays(todayUtc, -1))}-1001`,
      sku: 'MINYAK-2',
      quantity: 360,
      recommendedQty: 380,
      status: OrderStatus.SUBMITTED,
      notes: 'Stok habis di gudang. Mohon prioritaskan pengiriman untuk rak minyak goreng.',
      createdAt: daysAgo(1, 3, 15),
      approvedAt: null,
      receivedAt: null,
      cancelledAt: null,
      cancelReason: null,
    },
    {
      key: 'tisu',
      orderNumber: `PO-${compactDate(addDays(todayUtc, -2))}-1002`,
      sku: 'TISU-250',
      quantity: 180,
      recommendedQty: 180,
      status: OrderStatus.SUBMITTED,
      notes: 'Pemesanan rutin dua mingguan.',
      createdAt: daysAgo(2, 6, 40),
      approvedAt: null,
      receivedAt: null,
      cancelledAt: null,
      cancelReason: null,
    },
    {
      key: 'susu',
      orderNumber: `PO-${compactDate(addDays(todayUtc, -3))}-1003`,
      sku: 'SUSU-1L',
      quantity: 420,
      recommendedQty: 420,
      status: OrderStatus.APPROVED,
      notes: 'Stok menipis dan mendekati kedaluwarsa; kirim batch produksi terbaru.',
      createdAt: daysAgo(3, 2, 20),
      approvedAt: daysAgo(2, 4, 5),
      receivedAt: null,
      cancelledAt: null,
      cancelReason: null,
    },
    {
      key: 'beras',
      orderNumber: `PO-${compactDate(addDays(todayUtc, -10))}-1004`,
      sku: 'BERAS-5',
      quantity: 100,
      recommendedQty: 100,
      status: OrderStatus.RECEIVED,
      notes: 'Pesanan bulanan beras premium.',
      createdAt: daysAgo(10, 2, 30),
      approvedAt: daysAgo(9, 3, 10),
      receivedAt: daysAgo(3, 1, 45),
      cancelledAt: null,
      cancelReason: null,
    },
    {
      key: 'shampo',
      orderNumber: `PO-${compactDate(addDays(todayUtc, -6))}-1005`,
      sku: 'SHAMPO-170',
      quantity: 60,
      recommendedQty: 60,
      status: OrderStatus.CANCELLED,
      notes: 'Penawaran harga lama.',
      createdAt: daysAgo(6, 1, 50),
      approvedAt: null,
      receivedAt: null,
      cancelledAt: daysAgo(5, 5, 25),
      cancelReason: 'Harga supplier naik; menunggu penawaran ulang.',
    },
  ];

  const orders = new Map<string, { id: string; orderNumber: string; quantity: number }>();
  for (const order of orderSeed) {
    const product = productBySku.get(order.sku)!;
    const created = await prisma.purchaseOrder.create({
      data: {
        orderNumber: order.orderNumber,
        productId: product.id,
        supplierId: supplierIdByCode(product.seed.supplier),
        quantity: order.quantity,
        unitPrice: product.seed.price,
        estimatedTotal: order.quantity * product.seed.price,
        status: order.status,
        notes: order.notes,
        recommendedQty: order.recommendedQty,
        cancelReason: order.cancelReason,
        createdById: purchasing.id,
        approvedById: order.approvedAt ? manager.id : null,
        createdAt: order.createdAt,
        approvedAt: order.approvedAt,
        receivedAt: order.receivedAt,
        cancelledAt: order.cancelledAt,
      },
    });
    orders.set(order.key, { id: created.id, orderNumber: created.orderNumber, quantity: order.quantity });
  }

  /* ------------------------ Transaksi stok (28 hari terakhir) ----------------- */
  console.log('Membuat riwayat transaksi stok...');
  interface TxnEvent {
    dayOffset: number;
    hours: number;
    minutes: number;
    type: TransactionType;
    quantity: number;
    note: string;
    reference: string | null;
    userId: string;
    fixedBefore?: number;
    fixedAfter?: number;
  }

  for (const record of productRecords) {
    const { seed, index, id } = record;
    const rng = createRng(5000 + index * 131);
    const events: TxnEvent[] = [];
    const daySales = salesBySku.get(seed.sku)!;

    // Barang masuk / restock berkala.
    const restockQty = Math.round(Math.max(18, seed.base * 6 + (seed.base === 0 ? 12 : 0)));
    events.push({
      dayOffset: -16,
      hours: 2,
      minutes: 10 + (index % 40),
      type: TransactionType.IN,
      quantity: restockQty,
      note: 'Penerimaan barang rutin dari supplier',
      reference: `SJ-${compactDate(addDays(todayUtc, -16))}-${String(index + 1).padStart(3, '0')}`,
      userId: warehouse.id,
    });

    // Barang keluar karena rusak untuk sebagian barang.
    if (index % 3 === 1) {
      events.push({
        dayOffset: -9,
        hours: 5,
        minutes: 20,
        type: TransactionType.OUT,
        quantity: -(3 + (index % 4)),
        note: 'Barang rusak ditarik dari rak',
        reference: null,
        userId: warehouse.id,
      });
    }

    // Transaksi penjualan yang sesuai dengan data penjualan harian.
    if (seed.base > 0) {
      const saleQty = daySales.get(-6) ?? 0;
      if (saleQty > 0) {
        events.push({
          dayOffset: -6,
          hours: 10,
          minutes: 5,
          type: TransactionType.SALE,
          quantity: -saleQty,
          note: 'Penjualan harian toko',
          reference: 'POS Harian',
          userId: warehouse.id,
        });
      }
    }

    // Penerimaan pesanan BERAS yang sudah berstatus RECEIVED.
    if (seed.sku === 'BERAS-5') {
      const berasOrder = orders.get('beras')!;
      events.push({
        dayOffset: -3,
        hours: 1,
        minutes: 47,
        type: TransactionType.RECEIPT,
        quantity: berasOrder.quantity,
        note: `Penerimaan pesanan ${berasOrder.orderNumber} dari PT Sumber Pangan Nusantara`,
        reference: berasOrder.orderNumber,
        userId: purchasing.id,
      });
    }

    // Penyesuaian stok opname untuk sebagian barang (kecuali yang punya penerimaan pesanan).
    if (seed.sku !== 'BERAS-5' && index % 4 === 2) {
      events.push({
        dayOffset: -2,
        hours: 8,
        minutes: 15 + (index % 20),
        type: TransactionType.ADJUSTMENT,
        quantity: index % 8 === 2 ? 4 : -3,
        note: 'Hasil stok opname mingguan',
        reference: `OPNAME-${compactDate(addDays(todayUtc, -2))}`,
        userId: index % 8 === 2 ? warehouse.id : admin.id,
      });
    } else if (seed.sku !== 'BERAS-5' && index % 5 === 0) {
      // Barang masuk tambahan skala kecil.
      events.push({
        dayOffset: -4,
        hours: 4,
        minutes: 25,
        type: TransactionType.IN,
        quantity: 5 + Math.round(rng() * 6),
        note: 'Retur barang layak jual dari area toko',
        reference: null,
        userId: warehouse.id,
      });
    }

    events.sort((a, b) => a.dayOffset - b.dayOffset || a.minutes - b.minutes);

    // Hitung saldo awal agar seluruh transaksi berakhir tepat di stok saat ini.
    const nonOpening = events;
    let cumulative = 0;
    let minPrefix = 0;
    for (const event of nonOpening) {
      cumulative += event.quantity;
      minPrefix = Math.min(minPrefix, cumulative);
    }
    const startingBalance = -minPrefix;
    const netOther = cumulative;
    let openingQty = seed.stock - startingBalance - netOther;

    // Bila saldo awal negatif, kurangi peristiwa bertanda positif (mulai dari yang terbesar).
    if (openingQty < 0) {
      let deficit = -openingQty;
      const positives = [...nonOpening].filter((e) => e.quantity > 0).sort((a, b) => b.quantity - a.quantity);
      for (const event of positives) {
        if (deficit <= 0) break;
        const cut = Math.min(event.quantity, deficit);
        event.quantity -= cut;
        deficit -= cut;
      }
      // Buang peristiwa yang jumlahnya menjadi nol.
      for (let i = nonOpening.length - 1; i >= 0; i -= 1) {
        if (nonOpening[i].quantity === 0 && nonOpening[i].type !== TransactionType.ADJUSTMENT) nonOpening.splice(i, 1);
      }
      // Bila masih kurang, longgarkan saldo awal.
      if (deficit > 0) openingQty = 4;
      else openingQty = Math.max(0, seed.stock - startingBalance - nonOpening.reduce((sum, e) => sum + e.quantity, 0));
      if (openingQty < 0) openingQty = 0;
    }

    const openingEvent: TxnEvent | null =
      openingQty > 0
        ? {
            dayOffset: -23,
            hours: 1,
            minutes: 30 + (index % 25),
            type: TransactionType.IN,
            quantity: openingQty,
            note: 'Saldo awal persediaan periode',
            reference: `OPEN-${dayKey(addDays(todayUtc, -23)).replace(/-/g, '')}`,
            userId: warehouse.id,
          }
        : null;

    const allEvents = openingEvent ? [openingEvent, ...nonOpening] : nonOpening;
    let running = startingBalance;

    for (const event of allEvents) {
      const before = running;
      const after = before + event.quantity;
      if (after < 0) {
        // Pengaman: jangan pernah membuat riwayat stok negatif.
        continue;
      }
      const createdAt = atTime(addDays(todayUtc, event.dayOffset), event.hours, event.minutes);
      await prisma.stockTransaction.create({
        data: {
          productId: id,
          userId: event.userId,
          type: event.type,
          quantity: event.quantity,
          stockBefore: before,
          stockAfter: after,
          note: event.note,
          reference: event.reference,
          createdAt: createdAt.getTime() > Date.now() ? new Date(Date.now() - 60_000) : createdAt,
        },
      });
      running = after;
    }

    if (running !== seed.stock) {
      // Koreksi terakhir agar saldo akhir selalu sama dengan stok saat ini.
      const diff = seed.stock - running;
      if (diff !== 0) {
        const last = await prisma.stockTransaction.findFirst({ where: { productId: id }, orderBy: { createdAt: 'desc' } });
        const before = last ? last.stockAfter : 0;
        await prisma.stockTransaction.create({
          data: {
            productId: id,
            userId: warehouse.id,
            type: TransactionType.ADJUSTMENT,
            quantity: diff,
            stockBefore: before,
            stockAfter: seed.stock,
            note: 'Penyesuaian akhir data contoh',
            reference: 'SEED',
            createdAt: new Date(Date.now() - 45_000),
          },
        });
      }
    }
  }

  /* ------------------------------- Kejadian stok habis ------------------------ */
  console.log('Membuat riwayat kejadian stok habis...');
  const stockoutSeed: { sku: string; daysAgo: number; note: string }[] = [
    { sku: 'MINYAK-2', daysAgo: 26, note: 'Stok habis sebelum pengiriman berikutnya' },
    { sku: 'MINYAK-2', daysAgo: 17, note: 'Stok habis di rak gudang' },
    { sku: 'MINYAK-2', daysAgo: 2, note: 'Stok habis setelah penjualan akhir pekan' },
    { sku: 'TEH-350', daysAgo: 21, note: 'Stok habis saat jam sibuk' },
    { sku: 'TEH-350', daysAgo: 8, note: 'Stok habis sebelum restock datang' },
    { sku: 'SUSU-1L', daysAgo: 14, note: 'Stok habis di ruang pendingin' },
    { sku: 'ROTI-TW', daysAgo: 11, note: 'Stok habis sebelum pengiriman pagi' },
    { sku: 'DETERGEN-1', daysAgo: 6, note: 'Stok habis di rak kebutuhan rumah tangga' },
    { sku: 'GULA-1', daysAgo: 4, note: 'Stok habis setelah promo akhir pekan' },
    // Periode 30 hari sebelumnya (31–60 hari lalu) sebagai pembanding dampak bisnis.
    { sku: 'MINYAK-2', daysAgo: 34, note: 'Stok habis sebelum pengiriman berikutnya' },
    { sku: 'MINYAK-2', daysAgo: 41, note: 'Stok habis di rak gudang' },
    { sku: 'MINYAK-2', daysAgo: 52, note: 'Stok habis saat akhir pekan' },
    { sku: 'MINYAK-2', daysAgo: 58, note: 'Stok habis sebelum restock datang' },
    { sku: 'TEH-350', daysAgo: 33, note: 'Stok habis saat jam sibuk' },
    { sku: 'TEH-350', daysAgo: 44, note: 'Stok habis di rak minuman' },
    { sku: 'TEH-350', daysAgo: 55, note: 'Stok habis sebelum pengiriman datang' },
    { sku: 'SUSU-1L', daysAgo: 37, note: 'Stok habis di ruang pendingin' },
    { sku: 'SUSU-1L', daysAgo: 47, note: 'Stok habis sebelum pengiriman pagi' },
    { sku: 'SUSU-1L', daysAgo: 53, note: 'Stok habis saat promo susu' },
    { sku: 'ROTI-TW', daysAgo: 31, note: 'Stok habis sebelum pengiriman pagi' },
    { sku: 'ROTI-TW', daysAgo: 40, note: 'Stok habis di rak roti harian' },
    { sku: 'ROTI-TW', daysAgo: 49, note: 'Stok habis saat akhir pekan' },
    { sku: 'DETERGEN-1', daysAgo: 36, note: 'Stok habis di rak kebutuhan rumah tangga' },
    { sku: 'DETERGEN-1', daysAgo: 45, note: 'Stok habis sebelum restock datang' },
    { sku: 'GULA-1', daysAgo: 39, note: 'Stok habis setelah promo akhir pekan' },
  ];
  await prisma.stockoutEvent.createMany({
    data: stockoutSeed.map((item, index) => ({
      productId: productBySku.get(item.sku)!.id,
      occurredAt: atTime(addDays(todayUtc, -item.daysAgo), 6, 10 + index * 7),
      note: item.note,
    })),
  });

  /* -------------------------------- Notifikasi -------------------------------- */
  console.log('Membuat notifikasi contoh...');
  const allUsers = [admin, manager, warehouse, purchasing];
  const notifications: {
    userId: string;
    type: NotificationType;
    severity: NotificationSeverity;
    title: string;
    message: string;
    link: string | null;
    productId: string | null;
    orderId: string | null;
    dedupeKey: string;
    readAt: Date | null;
    createdAt: Date;
  }[] = [];

  const pushForAll = (
    baseKey: string,
    payload: Omit<(typeof notifications)[number], 'userId' | 'dedupeKey'>,
    perUser?: (user: { id: string; name: string; role: Role }) => Partial<Pick<(typeof notifications)[number], 'title' | 'message'>>
  ) => {
    for (const user of allUsers) {
      const override = perUser?.(user) ?? {};
      notifications.push({
        ...payload,
        ...override,
        userId: user.id,
        dedupeKey: `${baseKey}:${user.id}`,
      });
    }
  };

  const minyak = productBySku.get('MINYAK-2')!;
  const susu = productBySku.get('SUSU-1L')!;
  const beras = productBySku.get('BERAS-5')!;

  pushForAll(
    'seed:welcome',
    {
      type: NotificationType.SYSTEM,
      severity: NotificationSeverity.INFO,
      title: 'Selamat datang di Stoqo',
      message: 'Stoqo membantu memantau stok, mencatat pergerakan barang, dan menyiapkan rekomendasi pemesanan.',
      link: '/dashboard',
      productId: null,
      orderId: null,
      readAt: daysAgo(20, 2),
      createdAt: daysAgo(21, 1),
    },
    (user) => ({
      message: `Halo ${user.name}, Stoqo membantu memantau stok, mencatat pergerakan barang, dan menyiapkan rekomendasi pemesanan untuk peran Anda.`,
    })
  );

  pushForAll('seed:demo-data', {
    type: NotificationType.SYSTEM,
    severity: NotificationSeverity.SUCCESS,
    title: 'Data contoh berhasil dimuat',
    message: `Sebanyak ${PRODUCTS.length} barang, riwayat penjualan 90 hari, transaksi stok, dan pesanan contoh telah dimuat. Semua angka adalah data simulasi untuk prototipe internal.`,
    link: '/laporan',
    productId: null,
    orderId: null,
    readAt: daysAgo(19, 2),
    createdAt: daysAgo(20, 1),
  });

  const minyakOrder = orders.get('minyak')!;
  pushForAll(
    'seed:order:minyak:created',
    {
      type: NotificationType.ORDER_UPDATE,
      severity: NotificationSeverity.INFO,
      title: `Pesanan baru ${minyakOrder.orderNumber}`,
      message: `Tim Pengadaan membuat pesanan 360 pouch Minyak Goreng 2 L dari PT Sumber Pangan Nusantara. Menunggu persetujuan Manajer Toko.`,
      link: `/pemesanan?tab=pesanan&order=${minyakOrder.id}`,
      productId: minyak.id,
      orderId: minyakOrder.id,
      readAt: null,
      createdAt: daysAgo(1, 3, 15),
    },
    (user) =>
      user.role === 'MANAGER'
        ? {
            title: `Menunggu persetujuan: ${minyakOrder.orderNumber}`,
            message:
              'Pesanan 360 pouch Minyak Goreng 2 L dari PT Sumber Pangan Nusantara menunggu persetujuan Anda sebelum diproses supplier.',
          }
        : {}
  );

  const tisuOrder = orders.get('tisu')!;
  pushForAll('seed:order:tisu:created', {
    type: NotificationType.ORDER_UPDATE,
    severity: NotificationSeverity.INFO,
    title: `Pesanan baru ${tisuOrder.orderNumber}`,
    message: 'Tim Pengadaan membuat pesanan 180 pack Tisu Wajah 250 lembar dari PT Bersih Sentosa. Menunggu persetujuan Manajer Toko.',
    link: `/pemesanan?tab=pesanan&order=${tisuOrder.id}`,
    productId: productBySku.get('TISU-250')!.id,
    orderId: tisuOrder.id,
    readAt: null,
    createdAt: daysAgo(2, 6, 40),
  });

  const susuOrder = orders.get('susu')!;
  pushForAll('seed:order:susu:approved', {
    type: NotificationType.ORDER_UPDATE,
    severity: NotificationSeverity.INFO,
    title: `Pesanan ${susuOrder.orderNumber} disetujui`,
    message:
      'Pesanan 420 kotak Susu UHT Full Cream 1 L dari PT Segar Prima Dairy disetujui oleh Budi Santoso. Tim pengadaan dapat memproses pengiriman.',
    link: `/pemesanan?tab=pesanan&order=${susuOrder.id}`,
    productId: susu.id,
    orderId: susuOrder.id,
    readAt: null,
    createdAt: daysAgo(2, 4, 5),
  });

  const berasOrder = orders.get('beras')!;
  pushForAll('seed:order:beras:received', {
    type: NotificationType.ORDER_UPDATE,
    severity: NotificationSeverity.SUCCESS,
    title: `Pesanan ${berasOrder.orderNumber} diterima`,
    message:
      '100 karung Beras Premium 5 kg dari PT Sumber Pangan Nusantara telah diterima. Stok bertambah dan tercatat di riwayat transaksi.',
    link: `/barang?produk=${beras.id}`,
    productId: beras.id,
    orderId: berasOrder.id,
    readAt: daysAgo(3, 2),
    createdAt: daysAgo(3, 1, 47),
  });

  const shampoOrder = orders.get('shampo')!;
  pushForAll('seed:order:shampo:cancelled', {
    type: NotificationType.ORDER_UPDATE,
    severity: NotificationSeverity.INFO,
    title: `Pesanan ${shampoOrder.orderNumber} dibatalkan`,
    message: 'Pesanan 60 botol Shampo Anti Ketombe 170 ml dibatalkan. Alasan: harga supplier naik; menunggu penawaran ulang.',
    link: `/pemesanan?tab=pesanan&order=${shampoOrder.id}`,
    productId: productBySku.get('SHAMPO-170')!.id,
    orderId: shampoOrder.id,
    readAt: daysAgo(5, 6),
    createdAt: daysAgo(5, 5, 25),
  });

  // Kunci dedupe mengikuti format sinkronisasi peringatan otomatis (TIPE:produk:pengguna)
  // agar peringatan kedaluwarsa ini tidak dibuat ganda saat dashboard pertama kali dibuka.
  pushForAll(`EXPIRED:${productBySku.get('YOGURT-200')!.id}`, {
    type: NotificationType.EXPIRED,
    severity: NotificationSeverity.CRITICAL,
    title: 'Yogurt Stroberi 200 g sudah kedaluwarsa',
    message:
      'Tanggal kedaluwarsa sudah terlewati 3 hari. Tarik 41 cup dari ruang pendingin, lalu catat sebagai barang keluar agar tidak terjual.',
    link: `/barang?produk=${productBySku.get('YOGURT-200')!.id}`,
    productId: productBySku.get('YOGURT-200')!.id,
    orderId: null,
    readAt: null,
    createdAt: daysAgo(0, 0, 5),
  });

  await prisma.notification.createMany({ data: notifications });

  console.log('\nSeed Stoqo selesai:');
  console.log(`  - ${USERS.length} pengguna (admin, manajer, gudang, pengadaan)`);
  console.log(`  - ${CATEGORIES.length} kategori, ${SUPPLIERS.length} supplier, ${PRODUCTS.length} barang`);
  console.log(`  - ${STORES.length} gerai simulasi, ${storeStockRows.length} baris stok per gerai`);
  console.log(`  - ${saleRows.length} baris penjualan harian (90 hari)`);
  console.log(`  - ${orderSeed.length} pesanan pembelian contoh`);
  console.log(`  - ${stockoutSeed.length} kejadian stok habis (30 hari terakhir & sebelumnya)`);
  console.log('  - Transaksi stok, kejadian stok habis, pengaturan, dan notifikasi contoh');
}

main()
  .catch((error) => {
    console.error('Gagal menjalankan seed Stoqo:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
