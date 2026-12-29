import type { ExpiryState, StockStatusKey } from '@/lib/utils';
import type { Role } from '@/lib/roles';

/* ---------------------------------- Produk --------------------------------- */

export interface ProductDTO {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  unit: string;
  price: number;
  categoryId: string;
  categoryName: string;
  supplierId: string;
  supplierName: string;
  supplierLeadTime: number;
  quantity: number;
  minStock: number;
  maxStock: number;
  location: string;
  expiryDate: string | null;
  stockValue: number;
  status: StockStatusKey;
  expiryState: ExpiryState;
  daysToExpiry: number | null;
  isLow: boolean;
  isOverstock: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductTransactionDTO {
  id: string;
  type: 'IN' | 'OUT' | 'SALE' | 'ADJUSTMENT' | 'RECEIPT';
  typeLabel: string;
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  note: string | null;
  reference: string | null;
  createdAt: string;
  userName: string | null;
}

export interface ProductDetailDTO extends ProductDTO {
  recentTransactions: ProductTransactionDTO[];
  salesLast7: number;
  salesLast30: number;
  avgDailySales: number;
}

export interface CategoryDTO {
  id: string;
  name: string;
  description: string | null;
  productCount?: number;
}

export interface SupplierDTO {
  id: string;
  code: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  city: string;
  leadTimeDays: number;
  productCount?: number;
}

export interface ProductsPageData {
  products: ProductDTO[];
  categories: CategoryDTO[];
  suppliers: SupplierDTO[];
  settings: { expiryWarningDays: number; safetyStockBufferPercent: number };
}

/* -------------------------------- Pengguna --------------------------------- */

export interface SessionUserDTO {
  id: string;
  username: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface UserDTO extends SessionUserDTO {
  roleLabel: string;
  transactionCount?: number;
}

export interface DemoAccountDTO {
  role: Role;
  roleLabel: string;
  name: string;
  username: string;
  email: string;
  password: string;
}

/* ------------------------------- Notifikasi -------------------------------- */

export type NotificationSeverity = 'CRITICAL' | 'WARNING' | 'SUCCESS' | 'INFO';

export interface NotificationDTO {
  id: string;
  type: string;
  severity: NotificationSeverity;
  title: string;
  message: string;
  link: string | null;
  productId: string | null;
  orderId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationCounts {
  total: number;
  unread: number;
  critical: number;
  warning: number;
  success: number;
  info: number;
}

/* -------------------------------- Prediksi --------------------------------- */

export type ForecastUrgency = 'KRITIS' | 'TINGGI' | 'SEDANG' | 'AMAN';

export interface ForecastFactor {
  label: string;
  value: string;
  hint?: string;
}

export interface ForecastChartPoint {
  date: string;
  label: string;
  actual: number | null;
  forecast: number | null;
}

export interface ForecastResultDTO {
  productId: string;
  name: string;
  sku: string;
  categoryName: string;
  unit: string;
  currentStock: number;
  minStock: number;
  maxStock: number;
  expiryDate: string | null;
  supplierId: string;
  supplierName: string;
  leadTimeDays: number;
  price: number;
  avgDaily: number;
  avg7: number;
  avg30: number;
  trendPercent: number;
  stdDev: number;
  /** Stok pengaman sebelum buffer: 1,65 x simpangan baku x akar(waktu kirim), belum dibulatkan. */
  rawSafety: number;
  /** Kebutuhan 30 hari sebelum dibulatkan (dipakai pratinjau pengaturan buffer). */
  rawDemand30: number;
  safetyStock: number;
  reorderPoint: number;
  predicted7: number;
  predicted14: number;
  predicted30: number;
  recommendedQty: number;
  daysToStockout: number | null;
  stockoutDate: string | null;
  urgency: ForecastUrgency;
  urgencyLabel: string;
  confidence: number;
  overstock: boolean;
  explanation: string;
  factors: ForecastFactor[];
  chart: ForecastChartPoint[];
  generatedAt: string;
}

export interface ForecastSummaryDTO {
  totalProducts: number;
  needOrderCount: number;
  criticalCount: number;
  predicted7Total: number;
  predicted14Total: number;
  predicted30Total: number;
  avgConfidence: number;
}

export interface ForecastPayload {
  items: ForecastResultDTO[];
  summary: ForecastSummaryDTO;
  settings: { safetyStockBufferPercent: number; expiryWarningDays: number };
  generatedAt: string;
}

/* -------------------------------- Pemesanan -------------------------------- */

export type PurchaseOrderStatus = 'SUBMITTED' | 'APPROVED' | 'RECEIVED' | 'CANCELLED';

export interface PurchaseOrderDTO {
  id: string;
  orderNumber: string;
  productId: string;
  productName: string;
  productSku: string;
  categoryName: string;
  unit: string;
  supplierId: string;
  supplierName: string;
  supplierLeadTime: number;
  quantity: number;
  unitPrice: number;
  estimatedTotal: number;
  status: PurchaseOrderStatus;
  statusLabel: string;
  notes: string | null;
  recommendedQty: number | null;
  cancelReason: string | null;
  createdById: string;
  createdByName: string;
  approvedByName: string | null;
  createdAt: string;
  approvedAt: string | null;
  receivedAt: string | null;
  cancelledAt: string | null;
  currentStock: number;
  predicted30Now: number;
  recommendedQtyNow: number;
}

export interface RecommendationDTO {
  productId: string;
  name: string;
  sku: string;
  categoryName: string;
  unit: string;
  currentStock: number;
  minStock: number;
  maxStock: number;
  predicted7: number;
  predicted14: number;
  predicted30: number;
  recommendedQty: number;
  supplierId: string;
  supplierName: string;
  supplierLeadTime: number;
  price: number;
  estimatedCost: number;
  urgency: ForecastUrgency;
  urgencyLabel: string;
  daysToStockout: number | null;
  stockStatus: StockStatusKey;
  activeOrder: PurchaseOrderDTO | null;
}

/* -------------------------------- Dashboard -------------------------------- */

export interface DashboardSalesPoint {
  date: string;
  label: string;
  units: number;
  revenue: number;
}

export interface DashboardData {
  generatedAt: string;
  kpis: {
    totalStock: number;
    totalProducts: number;
    lowStockCount: number;
    almostOutCount: number;
    outOfStockCount: number;
    nearExpiryCount: number;
    expiredCount: number;
    safeCount: number;
    overstockCount: number;
    stockValue: number;
    sales7: number;
    revenue7: number;
    pendingOrders: number;
  };
  sales7: DashboardSalesPoint[];
  sales7ChangePercent: number | null;
  notifications: NotificationDTO[];
  attention: {
    productId: string;
    name: string;
    sku: string;
    categoryName: string;
    quantity: number;
    minStock: number;
    unit: string;
    status: StockStatusKey;
    daysToExpiry: number | null;
  }[];
  topRecommendations: {
    productId: string;
    name: string;
    supplierName: string;
    currentStock: number;
    recommendedQty: number;
    predicted30: number;
    urgency: ForecastUrgency;
    urgencyLabel: string;
    unit: string;
  }[];
  recentTransactions: {
    id: string;
    productId: string;
    productName: string;
    type: ProductTransactionDTO['type'];
    typeLabel: string;
    quantity: number;
    stockAfter: number;
    unit: string;
    createdAt: string;
    userName: string | null;
  }[];
  categoryBreakdown: { categoryId: string; name: string; quantity: number; productCount: number }[];
  /** Tanggal terakhir data penjualan tersedia (YYYY-MM-DD); dipakai sebagai ujung grafik 7 hari. */
  salesThrough: string;
  /** Benar bila data penjualan sudah mencakup hari ini. */
  salesThroughToday: boolean;
  unreadNotifications: number;
  userCount: number;
  /** Ringkasan prediksi kebutuhan barang; null bila peran tidak berhak melihat prediksi. */
  forecast: DashboardForecastDTO | null;
}

export interface DashboardForecastDTO {
  predicted7Total: number;
  predicted14Total: number;
  predicted30Total: number;
  needOrderCount: number;
  criticalCount: number;
}

/* --------------------------------- Laporan --------------------------------- */

export interface ReportRange {
  fromKey: string;
  toKey: string;
  fromLabel: string;
  toLabel: string;
  rangeLabel: string;
  days: number;
}

export interface ReportProductRow {
  productId: string;
  name: string;
  sku: string;
  categoryName: string;
  unit: string;
  unitsSold: number;
  revenue: number;
  currentStock: number;
}

export interface ReportStockoutRow {
  productId: string;
  name: string;
  sku: string;
  categoryName: string;
  unit: string;
  count: number;
  lastOccurredAt: string;
}

export interface ReportTransactionRow {
  id: string;
  productName: string;
  productSku: string;
  unit: string;
  type: ProductTransactionDTO['type'];
  typeLabel: string;
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  note: string | null;
  reference: string | null;
  userName: string | null;
  createdAt: string;
}

export interface ReportData {
  range: ReportRange;
  generatedAt: string;
  summary: {
    unitsSold: number;
    revenue: number;
    stockIn: number;
    stockOut: number;
    transactionCount: number;
    stockoutEvents: number;
    productsSold: number;
  };
  dailySales: { date: string; label: string; units: number; revenue: number }[];
  stockMovement: { date: string; label: string; masuk: number; keluar: number }[];
  topProducts: ReportProductRow[];
  bottomProducts: ReportProductRow[];
  stockouts: ReportStockoutRow[];
  transactions: ReportTransactionRow[];
}

/* ------------------------------- Pengaturan -------------------------------- */

export interface AppSettingsDTO {
  expiryWarningDays: number;
  safetyStockBufferPercent: number;
}

export interface DashboardOrderSummary {
  pendingApproval: number;
  approvedAwaitingReceipt: number;
}

/* --------------------------------- Pemasok --------------------------------- */

export interface SupplierProductDTO {
  id: string;
  sku: string;
  name: string;
  categoryName: string;
  unit: string;
  price: number;
  quantity: number;
  minStock: number;
  stockValue: number;
  status: StockStatusKey;
}

export interface SupplierOrderDTO {
  id: string;
  orderNumber: string;
  productName: string;
  productSku: string;
  unit: string;
  quantity: number;
  estimatedTotal: number;
  status: PurchaseOrderStatus;
  statusLabel: string;
  createdAt: string;
  approvedAt: string | null;
  receivedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  /** Lama pengiriman aktual (hari) untuk pesanan yang sudah diterima; null bila belum diterima. */
  deliveryDays: number | null;
}

export interface SupplierOverviewDTO {
  id: string;
  code: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  city: string;
  leadTimeDays: number;
  products: SupplierProductDTO[];
  productCount: number;
  totalStock: number;
  stockValue: number;
  lowStockCount: number;
  orders: SupplierOrderDTO[];
  orderCount: number;
  statusCounts: Record<PurchaseOrderStatus, number>;
  activeOrders: SupplierOrderDTO[];
  lastDelivery: SupplierOrderDTO | null;
  averageDeliveryDays: number | null;
}

export interface SuppliersPageData {
  generatedAt: string;
  suppliers: SupplierOverviewDTO[];
  cities: string[];
  summary: {
    supplierCount: number;
    productCount: number;
    averageLeadTime: number;
    activeOrderCount: number;
    receivedOrderCount: number;
  };
}

/* --------------------------------- Gerai ---------------------------------- */

export interface StoreStockRowDTO {
  productId: string;
  sku: string;
  name: string;
  categoryName: string;
  unit: string;
  price: number;
  quantity: number;
  minStock: number;
  maxStock: number;
  stockValue: number;
  status: StockStatusKey;
}

export interface StoreDTO {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  type: string;
  isMain: boolean;
  totalUnits: number;
  skuCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  stockValue: number;
  stocks: StoreStockRowDTO[];
}

export interface StoreComparisonRowDTO {
  productId: string;
  sku: string;
  name: string;
  categoryName: string;
  unit: string;
  quantities: Record<string, number>;
  total: number;
}

export interface StoresPageData {
  generatedAt: string;
  generatedDateKey: string;
  stores: StoreDTO[];
  comparison: StoreComparisonRowDTO[];
  totalInventory: number;
  totalProducts: number;
}

/* ------------------------------ Dampak Bisnis ------------------------------ */

/** Sumber bukti setiap angka: data contoh terukur, hasil simulasi/asumsi, atau target internal. */
export type ImpactEvidence = 'DATA' | 'SIMULASI' | 'TARGET';

export interface ImpactStockoutProductDTO {
  name: string;
  sku: string;
  unit: string;
  current: number;
  previous: number;
}

export interface ImpactDataDTO {
  generatedAt: string;
  currentPeriodLabel: string;
  previousPeriodLabel: string;
  stockout: {
    current: number;
    previous: number;
    changePercent: number | null;
    avoided: number;
    topProducts: ImpactStockoutProductDTO[];
  };
  waste: {
    expiredUnits: number;
    expiredValue: number;
    nearExpiryUnits: number;
    nearExpiryValue: number;
    riskUnits: number;
    riskValue: number;
    targetReductionPercent: number;
    targetReductionUnits: number;
    targetSavingValue: number;
  };
  efficiency: {
    transactions30: number;
    productsCount: number;
    manualMinutesPerTransaction: number;
    stoqoMinutesPerTransaction: number;
    weeklyReportHoursManual: number;
    weeklyReportHoursStoqo: number;
    weeksPerMonth: number;
    manualHoursPerMonth: number;
    stoqoHoursPerMonth: number;
    hoursSavedPerMonth: number;
    efficiencyPercent: number;
  };
  cost: {
    wasteSaving: number;
    laborSaving: number;
    stockoutSaving: number;
    laborHourlyRate: number;
    lostSalesPerStockout: number;
    totalMonthlySaving: number;
    totalAnnualSaving: number;
  };
  assumptions: { label: string; value: string; note: string }[];
}
