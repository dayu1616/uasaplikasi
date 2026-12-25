import 'server-only';
import ExcelJS from 'exceljs';
import { formatDateTime, formatSignedNumber } from '@/lib/utils';
import type { ReportData } from '@/types/stoqo';

const PURPLE = 'FF5745D9';
const SIDEBAR = 'FF28236F';
const SOFT = 'FFF2F0FE';
const INK = 'FF1F2340';
const MUTED = 'FF5C6280';

function styleHeaderRow(row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: PURPLE } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FFD5D9E8' } } };
  });
  row.height = 22;
}

function addTitle(sheet: ExcelJS.Worksheet, title: string, period: string, maxCol: number) {
  sheet.mergeCells(1, 1, 1, maxCol);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SIDEBAR } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(1).height = 30;

  sheet.mergeCells(2, 1, 2, maxCol);
  const subtitle = sheet.getCell(2, 1);
  subtitle.value = `Stoqo — Smart Stock Management untuk Carrefour | Periode ${period}`;
  subtitle.font = { size: 10, color: { argb: MUTED } };
  subtitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT } };
  subtitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(2).height = 20;
}

function addSectionTitle(sheet: ExcelJS.Worksheet, row: number, title: string, maxCol: number) {
  sheet.mergeCells(row, 1, row, maxCol);
  const cell = sheet.getCell(row, 1);
  cell.value = title;
  cell.font = { bold: true, size: 11, color: { argb: INK } };
  cell.alignment = { vertical: 'middle' };
  sheet.getRow(row).height = 22;
}

export async function generateReportExcel(report: ReportData): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Stoqo — Carrefour';
  workbook.title = `Laporan Stoqo ${report.range.rangeLabel}`;
  workbook.created = new Date();
  const period = report.range.rangeLabel;

  /* ------------------------------- Ringkasan ------------------------------- */
  const summary = workbook.addWorksheet('Ringkasan', { views: [{ showGridLines: false }] });
  summary.columns = [{ width: 30 }, { width: 22 }, { width: 22 }, { width: 22 }];
  addTitle(summary, 'Laporan Persediaan & Penjualan', period, 4);

  addSectionTitle(summary, 4, 'Ringkasan periode', 4);
  const summaryRows: [string, string | number, string?][] = [
    ['Total penjualan (unit)', report.summary.unitsSold],
    ['Pendapatan penjualan (Rp)', report.summary.revenue],
    ['Barang masuk (unit)', report.summary.stockIn],
    ['Barang keluar (unit)', report.summary.stockOut],
    ['Jumlah transaksi stok', report.summary.transactionCount],
    ['Kejadian kehabisan stok', report.summary.stockoutEvents],
    ['Jumlah barang terjual', report.summary.productsSold],
  ];
  summaryRows.forEach(([label, value], index) => {
    const row = summary.getRow(5 + index);
    row.getCell(1).value = label;
    row.getCell(1).font = { bold: true, color: { argb: INK }, size: 10 };
    row.getCell(2).value = value;
    row.getCell(2).font = { color: { argb: INK }, size: 10 };
    if (label.includes('Rp')) row.getCell(2).numFmt = '"Rp"#,##0';
    else row.getCell(2).numFmt = '#,##0';
    row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8F9FD' } };
  });

  let cursor = 14;
  const addProductSection = (title: string, rows: ReportData['topProducts']) => {
    addSectionTitle(summary, cursor, title, 4);
    cursor += 1;
    const header = summary.getRow(cursor);
    header.values = ['Nama Barang', 'Kategori', 'Terjual (unit)', 'Pendapatan (Rp)'];
    styleHeaderRow(header);
    cursor += 1;
    if (rows.length === 0) {
      summary.getCell(cursor, 1).value = 'Belum ada data barang.';
      cursor += 2;
      return;
    }
    for (const item of rows) {
      const row = summary.getRow(cursor);
      row.values = [item.name, item.categoryName, item.unitsSold, item.revenue];
      row.getCell(3).numFmt = '#,##0';
      row.getCell(4).numFmt = '"Rp"#,##0';
      row.eachCell((cell) => {
        cell.font = { size: 10, color: { argb: INK } };
        cell.border = { bottom: { style: 'hair', color: { argb: 'FFE7E9F2' } } };
      });
      cursor += 1;
    }
    cursor += 1;
  };
  addProductSection('Barang paling banyak terjual', report.topProducts);
  addProductSection('Barang paling sedikit terjual', report.bottomProducts);

  addSectionTitle(summary, cursor, 'Barang yang sering mengalami kehabisan stok', 4);
  cursor += 1;
  const stockoutHeader = summary.getRow(cursor);
  stockoutHeader.values = ['Nama Barang', 'Kategori', 'Jumlah kejadian', 'Terakhir terjadi'];
  styleHeaderRow(stockoutHeader);
  cursor += 1;
  if (report.stockouts.length === 0) {
    summary.getCell(cursor, 1).value = 'Tidak ada kejadian kehabisan stok pada periode ini.';
    cursor += 2;
  } else {
    for (const item of report.stockouts) {
      const row = summary.getRow(cursor);
      row.values = [item.name, item.categoryName, item.count, formatDateTime(item.lastOccurredAt)];
      row.eachCell((cell) => {
        cell.font = { size: 10, color: { argb: INK } };
        cell.border = { bottom: { style: 'hair', color: { argb: 'FFE7E9F2' } } };
      });
      cursor += 1;
    }
    cursor += 1;
  }
  summary.mergeCells(cursor, 1, cursor, 4);
  const note = summary.getCell(cursor, 1);
  note.value = 'Catatan: data merupakan data simulasi Carrefour. Prediksi memakai metode statistik, bukan AI generatif.';
  note.font = { italic: true, size: 9, color: { argb: MUTED } };
  note.alignment = { wrapText: true };
  summary.getRow(cursor).height = 28;

  /* ----------------------------- Penjualan Harian --------------------------- */
  const sales = workbook.addWorksheet('Penjualan Harian');
  sales.columns = [{ width: 16 }, { width: 18 }, { width: 20 }];
  addTitle(sales, 'Penjualan Harian', period, 3);
  const salesHeader = sales.getRow(4);
  salesHeader.values = ['Tanggal', 'Unit Terjual', 'Pendapatan (Rp)'];
  styleHeaderRow(salesHeader);
  report.dailySales.forEach((row, index) => {
    const excelRow = sales.getRow(5 + index);
    excelRow.values = [row.date, row.units, row.revenue];
    excelRow.getCell(2).numFmt = '#,##0';
    excelRow.getCell(3).numFmt = '"Rp"#,##0';
  });
  sales.views = [{ state: 'frozen', ySplit: 4 }];

  /* ----------------------------- Pergerakan Stok ---------------------------- */
  const movement = workbook.addWorksheet('Pergerakan Stok');
  movement.columns = [{ width: 16 }, { width: 18 }, { width: 18 }];
  addTitle(movement, 'Perubahan Persediaan Harian', period, 3);
  const movementHeader = movement.getRow(4);
  movementHeader.values = ['Tanggal', 'Barang Masuk (unit)', 'Barang Keluar (unit)'];
  styleHeaderRow(movementHeader);
  report.stockMovement.forEach((row, index) => {
    const excelRow = movement.getRow(5 + index);
    excelRow.values = [row.date, row.masuk, row.keluar];
    excelRow.getCell(2).numFmt = '#,##0';
    excelRow.getCell(3).numFmt = '#,##0';
  });
  movement.views = [{ state: 'frozen', ySplit: 4 }];

  /* ---------------------------- Riwayat Transaksi --------------------------- */
  const history = workbook.addWorksheet('Riwayat Transaksi');
  history.columns = [
    { width: 20 },
    { width: 30 },
    { width: 14 },
    { width: 18 },
    { width: 13 },
    { width: 13 },
    { width: 20 },
    { width: 24 },
    { width: 34 },
    { width: 20 },
  ];
  addTitle(history, 'Riwayat Barang Masuk dan Keluar', period, 10);
  const historyHeader = history.getRow(4);
  historyHeader.values = [
    'Tanggal & Waktu',
    'Nama Barang',
    'Kode',
    'Jenis Transaksi',
    'Jumlah',
    'Stok Sebelum',
    'Stok Sesudah',
    'Petugas',
    'Catatan',
    'Referensi',
  ];
  styleHeaderRow(historyHeader);
  report.transactions.forEach((txn, index) => {
    const excelRow = history.getRow(5 + index);
    excelRow.values = [
      formatDateTime(txn.createdAt),
      txn.productName,
      txn.productSku,
      txn.typeLabel,
      `${formatSignedNumber(txn.quantity)} ${txn.unit}`,
      txn.stockBefore,
      txn.stockAfter,
      txn.userName ?? '-',
      txn.note ?? '-',
      txn.reference ?? '-',
    ];
    excelRow.getCell(6).numFmt = '#,##0';
    excelRow.getCell(7).numFmt = '#,##0';
    excelRow.getCell(5).font = {
      color: { argb: txn.quantity >= 0 ? 'FF147D58' : 'FFD33A43' },
      size: 10,
      bold: true,
    };
    excelRow.eachCell((cell) => {
      cell.font = cell.font ?? { size: 10, color: { argb: INK } };
      cell.border = { bottom: { style: 'hair', color: { argb: 'FFE7E9F2' } } };
    });
  });
  history.views = [{ state: 'frozen', ySplit: 4 }];
  history.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: 10 } };

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
