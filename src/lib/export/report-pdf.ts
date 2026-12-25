import 'server-only';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';
import { formatCurrency, formatDateTime, formatNumber, formatSignedNumber } from '@/lib/utils';
import type { ReportData } from '@/types/stoqo';

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 40;
const CONTENT_W = PAGE_W - MARGIN * 2;

const COLORS = {
  primary: rgb(0.341, 0.271, 0.851),
  primarySoft: rgb(0.949, 0.941, 0.996),
  sidebar: rgb(0.157, 0.137, 0.435),
  ink: rgb(0.122, 0.137, 0.251),
  muted: rgb(0.361, 0.384, 0.502),
  line: rgb(0.906, 0.914, 0.949),
  surface: rgb(0.973, 0.976, 0.992),
  success: rgb(0.078, 0.49, 0.345),
  accent: rgb(0.145, 0.388, 0.922),
  warning: rgb(0.663, 0.392, 0),
  danger: rgb(0.827, 0.227, 0.263),
  white: rgb(1, 1, 1),
};

/** Standard font PDF hanya mendukung Latin-1; ganti karakter umum agar tidak error. */
function safeText(value: string): string {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2192/g, '->')
    .replace(/\u2264/g, '<=')
    .replace(/\u00d7/g, 'x')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function fitText(text: string, font: PDFFont, size: number, maxWidth: number): string {
  const clean = safeText(text);
  if (font.widthOfTextAtSize(clean, size) <= maxWidth) return clean;
  let result = clean;
  while (result.length > 1 && font.widthOfTextAtSize(`${result}...`, size) > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result}...`;
}

interface Series {
  name: string;
  color: RGB;
  values: number[];
}

class ReportPdfBuilder {
  private doc!: PDFDocument;
  private regular!: PDFFont;
  private bold!: PDFFont;
  private pages: PDFPage[] = [];
  private page!: PDFPage;
  private y = 0;
  private periodLabel = '';

  async build(report: ReportData): Promise<Uint8Array> {
    this.doc = await PDFDocument.create();
    this.regular = await this.doc.embedFont(StandardFonts.Helvetica);
    this.bold = await this.doc.embedFont(StandardFonts.HelveticaBold);
    this.periodLabel = report.range.rangeLabel;
    this.doc.setTitle(`Laporan Stoqo ${report.range.rangeLabel}`);
    this.doc.setAuthor('Stoqo — Carrefour');
    this.doc.setSubject('Laporan persediaan dan penjualan');
    this.doc.setCreator('Stoqo Smart Stock Management');

    this.addPage();
    this.drawSummary(report);
    this.drawLineChart('Grafik penjualan harian (unit)', report.dailySales.map((row) => row.label), [
      { name: 'Unit terjual', color: COLORS.primary, values: report.dailySales.map((row) => row.units) },
    ]);
    this.spacer(10);
    this.drawLineChart('Grafik perubahan persediaan (unit)', report.stockMovement.map((row) => row.label), [
      { name: 'Masuk', color: COLORS.success, values: report.stockMovement.map((row) => row.masuk) },
      { name: 'Keluar', color: COLORS.accent, values: report.stockMovement.map((row) => row.keluar) },
    ]);
    this.spacer(8);
    this.drawNote(
      'Catatan: Seluruh angka berasal dari data simulasi Carrefour yang tersimpan di basis data Stoqo. Prediksi stok memakai metode statistik, bukan model AI generatif.'
    );

    this.addPage();
    this.sectionTitle('Barang paling banyak terjual');
    this.drawProductTable(
      report.topProducts,
      ['Barang', 'Kategori', 'Terjual', 'Pendapatan'],
      [188, 112, 70, 145],
      ['left', 'left', 'right', 'right']
    );
    this.spacer(10);
    this.sectionTitle('Barang paling sedikit terjual');
    this.drawProductTable(
      report.bottomProducts,
      ['Barang', 'Kategori', 'Terjual', 'Pendapatan'],
      [188, 112, 70, 145],
      ['left', 'left', 'right', 'right']
    );
    this.spacer(10);
    this.sectionTitle('Barang yang sering mengalami kehabisan stok');
    this.drawStockoutTable(report);
    this.spacer(12);
    this.sectionTitle('Riwayat barang masuk dan keluar');
    this.drawTransactionTable(report);

    // Footer & nomor halaman.
    const total = this.pages.length;
    this.pages.forEach((page, index) => {
      page.drawLine({
        start: { x: MARGIN, y: 34 },
        end: { x: PAGE_W - MARGIN, y: 34 },
        thickness: 0.6,
        color: COLORS.line,
      });
      page.drawText(`Stoqo untuk Carrefour - Laporan ${safeText(report.range.fromKey)} s.d. ${safeText(report.range.toKey)}`, {
        x: MARGIN,
        y: 21,
        size: 7.5,
        font: this.regular,
        color: COLORS.muted,
      });
      const pageLabel = `Halaman ${index + 1} dari ${total}`;
      page.drawText(pageLabel, {
        x: PAGE_W - MARGIN - this.regular.widthOfTextAtSize(pageLabel, 7.5),
        y: 21,
        size: 7.5,
        font: this.regular,
        color: COLORS.muted,
      });
    });

    return this.doc.save();
  }

  private addPage() {
    this.page = this.doc.addPage([PAGE_W, PAGE_H]);
    this.pages.push(this.page);
    const first = this.pages.length === 1;
    const bandHeight = first ? 92 : 48;
    this.page.drawRectangle({
      x: 0,
      y: PAGE_H - bandHeight,
      width: PAGE_W,
      height: bandHeight,
      color: COLORS.sidebar,
    });
    this.page.drawText('Stoqo', {
      x: MARGIN,
      y: PAGE_H - 36,
      size: first ? 22 : 15,
      font: this.bold,
      color: COLORS.white,
    });
    const stoqoWidth = this.bold.widthOfTextAtSize('Stoqo', first ? 22 : 15);
    this.page.drawText('Smart Stock Management - Carrefour', {
      x: MARGIN + stoqoWidth + 10,
      y: PAGE_H - 36,
      size: first ? 9.5 : 8.5,
      font: this.regular,
      color: rgb(0.82, 0.82, 0.95),
    });
    if (first) {
      this.page.drawText('Laporan Persediaan & Penjualan', {
        x: MARGIN,
        y: PAGE_H - 62,
        size: 15,
        font: this.bold,
        color: COLORS.white,
      });
      this.page.drawText(safeText(`Periode ${this.periodLabel}`), {
        x: MARGIN,
        y: PAGE_H - 78,
        size: 9.5,
        font: this.regular,
        color: rgb(0.86, 0.86, 0.96),
      });
    } else {
      const text = safeText(`Periode ${this.periodLabel}`);
      this.page.drawText(text, {
        x: PAGE_W - MARGIN - this.regular.widthOfTextAtSize(text, 8.5),
        y: PAGE_H - 33,
        size: 8.5,
        font: this.regular,
        color: rgb(0.86, 0.86, 0.96),
      });
    }
    this.y = PAGE_H - bandHeight - 24;
  }

  private ensureSpace(height: number) {
    if (this.y - height < 48) this.addPage();
  }

  private spacer(height: number) {
    this.y -= height;
  }

  private drawNote(text: string) {
    this.ensureSpace(34);
    const lines = this.wrap(text, this.regular, 8, CONTENT_W - 16);
    const height = lines.length * 11 + 12;
    this.page.drawRectangle({
      x: MARGIN,
      y: this.y - height,
      width: CONTENT_W,
      height,
      color: COLORS.primarySoft,
    });
    let cursor = this.y - 15;
    for (const line of lines) {
      this.page.drawText(line, { x: MARGIN + 8, y: cursor, size: 8, font: this.regular, color: COLORS.sidebar });
      cursor -= 11;
    }
    this.y -= height;
  }

  private wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
    const words = safeText(text).split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  private sectionTitle(title: string) {
    this.ensureSpace(30);
    this.page.drawText(safeText(title), {
      x: MARGIN,
      y: this.y - 11,
      size: 11.5,
      font: this.bold,
      color: COLORS.ink,
    });
    this.y -= 20;
  }

  private drawSummary(report: ReportData) {
    this.sectionTitle('Ringkasan periode');
    const cards = [
      { label: 'Total penjualan', value: `${formatNumber(report.summary.unitsSold)} unit`, note: `${report.summary.productsSold} barang terjual`, color: COLORS.primary },
      { label: 'Pendapatan penjualan', value: formatCurrency(report.summary.revenue, true), note: formatCurrency(report.summary.revenue), color: COLORS.accent },
      { label: 'Barang masuk', value: `${formatNumber(report.summary.stockIn)} unit`, note: 'Termasuk penerimaan pesanan', color: COLORS.success },
      { label: 'Barang keluar', value: `${formatNumber(report.summary.stockOut)} unit`, note: 'Penjualan, keluar, penyesuaian', color: COLORS.warning },
      { label: 'Transaksi stok', value: `${formatNumber(report.summary.transactionCount)} catatan`, note: 'Riwayat masuk dan keluar', color: COLORS.sidebar },
      { label: 'Kejadian stok habis', value: `${formatNumber(report.summary.stockoutEvents)} kali`, note: 'Tercatat saat stok mencapai 0', color: COLORS.danger },
    ];
    const gap = 8;
    const cardW = (CONTENT_W - gap * 2) / 3;
    const cardH = 52;
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        const card = cards[row * 3 + col];
        const x = MARGIN + col * (cardW + gap);
        const top = this.y - row * (cardH + gap);
        this.page.drawRectangle({ x, y: top - cardH, width: cardW, height: cardH, color: COLORS.surface, borderColor: COLORS.line, borderWidth: 0.7 });
        this.page.drawRectangle({ x, y: top - 3, width: cardW, height: 3, color: card.color });
        this.page.drawText(safeText(card.label), { x: x + 9, y: top - 17, size: 7.2, font: this.regular, color: COLORS.muted });
        this.page.drawText(fitText(card.value, this.bold, 13, cardW - 18), { x: x + 9, y: top - 33, size: 13, font: this.bold, color: COLORS.ink });
        this.page.drawText(fitText(card.note, this.regular, 6.8, cardW - 18), { x: x + 9, y: top - 45, size: 6.8, font: this.regular, color: COLORS.muted });
      }
    }
    this.y -= 2 * cardH + gap + 14;
  }

  private drawLineChart(title: string, labels: string[], series: Series[]) {
    const height = 138;
    this.ensureSpace(height + 8);
    const top = this.y;
    const bottom = top - height;
    this.page.drawRectangle({
      x: MARGIN,
      y: bottom,
      width: CONTENT_W,
      height,
      color: COLORS.surface,
      borderColor: COLORS.line,
      borderWidth: 0.7,
    });
    this.page.drawText(safeText(title), { x: MARGIN + 10, y: top - 16, size: 9, font: this.bold, color: COLORS.ink });

    // Legenda di kanan atas.
    let legendX = MARGIN + CONTENT_W - 10;
    for (let i = series.length - 1; i >= 0; i -= 1) {
      const item = series[i];
      const textW = this.regular.widthOfTextAtSize(safeText(item.name), 7);
      legendX -= textW;
      this.page.drawText(safeText(item.name), { x: legendX, y: top - 15, size: 7, font: this.regular, color: COLORS.muted });
      legendX -= 10;
      this.page.drawRectangle({ x: legendX, y: top - 14, width: 6, height: 6, color: item.color });
      legendX -= 12;
    }

    const plotLeft = MARGIN + 38;
    const plotRight = MARGIN + CONTENT_W - 12;
    const plotTop = top - 32;
    const plotBottom = bottom + 22;
    const plotW = plotRight - plotLeft;
    const plotH = plotTop - plotBottom;
    const count = labels.length;
    const maxValue = Math.max(1, ...series.flatMap((item) => item.values));
    const niceMax = niceCeil(maxValue);

    // Grid dan label sumbu Y.
    for (let i = 0; i <= 2; i += 1) {
      const value = (niceMax * i) / 2;
      const gy = plotBottom + (plotH * i) / 2;
      this.page.drawLine({
        start: { x: plotLeft, y: gy },
        end: { x: plotRight, y: gy },
        thickness: 0.5,
        color: COLORS.line,
      });
      const label = formatNumber(value);
      this.page.drawText(label, {
        x: plotLeft - 5 - this.regular.widthOfTextAtSize(label, 6.5),
        y: gy - 2,
        size: 6.5,
        font: this.regular,
        color: COLORS.muted,
      });
    }

    const xAt = (index: number) => (count <= 1 ? plotLeft + plotW / 2 : plotLeft + (plotW * index) / (count - 1));
    const yAt = (value: number) => plotBottom + (Math.max(0, value) / niceMax) * plotH;

    for (const item of series) {
      for (let index = 1; index < item.values.length; index += 1) {
        this.page.drawLine({
          start: { x: xAt(index - 1), y: yAt(item.values[index - 1]) },
          end: { x: xAt(index), y: yAt(item.values[index]) },
          thickness: 1.6,
          color: item.color,
        });
      }
      if (item.values.length > 0) {
        const points = item.values.length <= 31 ? item.values.map((_, i) => i) : [0, item.values.length - 1];
        for (const index of points) {
          this.page.drawCircle({ x: xAt(index), y: yAt(item.values[index]), size: 1.8, color: item.color });
        }
      }
    }

    // Label sumbu X: awal, tengah, akhir.
    if (count > 0) {
      const indices = count <= 2 ? Array.from({ length: count }, (_, i) => i) : [0, Math.floor((count - 1) / 2), count - 1];
      const unique = Array.from(new Set(indices));
      unique.forEach((index, position) => {
        const label = safeText(labels[index]);
        let lx = xAt(index) - this.regular.widthOfTextAtSize(label, 6.5) / 2;
        if (position === 0) lx = plotLeft;
        if (position === unique.length - 1 && unique.length > 1) lx = plotRight - this.regular.widthOfTextAtSize(label, 6.5);
        this.page.drawText(label, { x: lx, y: bottom + 8, size: 6.5, font: this.regular, color: COLORS.muted });
      });
    }

    if (series.every((item) => item.values.every((value) => value === 0))) {
      const empty = 'Belum ada data pada periode ini';
      this.page.drawText(empty, {
        x: plotLeft + plotW / 2 - this.regular.widthOfTextAtSize(empty, 8) / 2,
        y: plotBottom + plotH / 2,
        size: 8,
        font: this.regular,
        color: COLORS.muted,
      });
    }

    this.y -= height + 10;
  }

  private drawTableHeader(columns: string[], widths: number[], aligns: Array<'left' | 'right'>) {
    const rowH = 19;
    this.page.drawRectangle({ x: MARGIN, y: this.y - rowH, width: CONTENT_W, height: rowH, color: COLORS.primarySoft });
    let x = MARGIN;
    columns.forEach((col, index) => {
      const text = safeText(col);
      const tx = aligns[index] === 'right' ? x + widths[index] - 6 - this.bold.widthOfTextAtSize(text, 7.5) : x + 6;
      this.page.drawText(text, { x: tx, y: this.y - 12.5, size: 7.5, font: this.bold, color: COLORS.primary });
      x += widths[index];
    });
    this.y -= rowH;
  }

  private drawTableRow(
    cells: string[],
    widths: number[],
    aligns: Array<'left' | 'right'>,
    options?: { boldFirst?: boolean; colors?: (RGB | null)[] }
  ) {
    const rowH = 18;
    if (this.y - rowH < 48) {
      this.addPage();
      // Header diulang oleh pemanggil melalui drawTableHeader? Di sini kita gambar ulang header generik.
    }
    let x = MARGIN;
    cells.forEach((cell, index) => {
      const font = options?.boldFirst && index === 0 ? this.bold : this.regular;
      const text = fitText(cell, font, 7.2, widths[index] - 12);
      const tx = aligns[index] === 'right' ? x + widths[index] - 6 - font.widthOfTextAtSize(text, 7.2) : x + 6;
      this.page.drawText(text, {
        x: tx,
        y: this.y - 12,
        size: 7.2,
        font,
        color: options?.colors?.[index] ?? COLORS.ink,
      });
      x += widths[index];
    });
    this.page.drawLine({
      start: { x: MARGIN, y: this.y - rowH },
      end: { x: MARGIN + CONTENT_W, y: this.y - rowH },
      thickness: 0.5,
      color: COLORS.line,
    });
    this.y -= rowH;
  }

  private drawProductTable(rows: ReportData['topProducts'], headers: string[], widths: number[], aligns: Array<'left' | 'right'>) {
    const headerH = 19;
    this.ensureSpace(headerH + 18 + 6);
    this.drawTableHeader(headers, widths, aligns);
    if (rows.length === 0) {
      this.drawTableRow(['Belum ada data barang', '', '', ''], widths, aligns);
      return;
    }
    for (const row of rows) {
      if (this.y - 18 < 48) {
        this.addPage();
        this.drawTableHeader(headers, widths, aligns);
      }
      this.drawTableRow(
        [row.name, row.categoryName, `${formatNumber(row.unitsSold)} ${row.unit}`, formatCurrency(row.revenue)],
        widths,
        aligns
      );
    }
  }

  private drawStockoutTable(report: ReportData) {
    const widths = [200, 100, 70, 145];
    const aligns: Array<'left' | 'right'> = ['left', 'left', 'right', 'right'];
    const headers = ['Barang', 'Kategori', 'Kejadian', 'Terakhir'];
    this.ensureSpace(19 + 18 + 6);
    this.drawTableHeader(headers, widths, aligns);
    if (report.stockouts.length === 0) {
      this.page.drawText('Tidak ada kejadian kehabisan stok pada periode ini.', {
        x: MARGIN + 6,
        y: this.y - 13,
        size: 8,
        font: this.regular,
        color: COLORS.muted,
      });
      this.y -= 22;
      return;
    }
    for (const row of report.stockouts.slice(0, 8)) {
      if (this.y - 18 < 48) {
        this.addPage();
        this.drawTableHeader(headers, widths, aligns);
      }
      this.drawTableRow(
        [row.name, row.categoryName, `${row.count} kali`, formatDateTime(row.lastOccurredAt)],
        widths,
        aligns
      );
    }
  }

  private drawTransactionTable(report: ReportData) {
    const headers = ['Tanggal', 'Barang', 'Jenis', 'Jumlah', 'Stok', 'Petugas', 'Keterangan'];
    const widths = [62, 114, 72, 46, 57, 62, 102];
    const aligns: Array<'left' | 'right'> = ['left', 'left', 'left', 'right', 'right', 'left', 'left'];
    this.ensureSpace(19 + 18 + 6);
    this.drawTableHeader(headers, widths, aligns);

    if (report.transactions.length === 0) {
      this.page.drawText('Belum ada transaksi stok pada periode ini.', {
        x: MARGIN + 6,
        y: this.y - 13,
        size: 8,
        font: this.regular,
        color: COLORS.muted,
      });
      this.y -= 22;
      return;
    }

    for (const txn of report.transactions) {
      if (this.y - 18 < 48) {
        this.addPage();
        this.drawTableHeader(headers, widths, aligns);
      }
      const qtyColor = txn.quantity > 0 ? COLORS.success : txn.quantity < 0 ? COLORS.danger : COLORS.ink;
      this.drawTableRow(
        [
          formatDateTime(txn.createdAt),
          `${txn.productName} (${txn.productSku})`,
          txn.typeLabel,
          `${formatSignedNumber(txn.quantity)} ${txn.unit}`,
          `${formatNumber(txn.stockBefore)} > ${formatNumber(txn.stockAfter)}`,
          txn.userName ?? '-',
          txn.note ?? txn.reference ?? '-',
        ],
        widths,
        aligns,
        { colors: [null, null, null, qtyColor, null, null, null] }
      );
    }
  }
}

function niceCeil(value: number): number {
  if (value <= 10) return Math.ceil(value / 2) * 2;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;
  const step = normalized <= 1.2 ? 1.2 : normalized <= 1.5 ? 1.5 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 3 ? 3 : normalized <= 4 ? 4 : normalized <= 5 ? 5 : normalized <= 6 ? 6 : normalized <= 8 ? 8 : 10;
  return step * magnitude;
}

export async function generateReportPdf(report: ReportData): Promise<Uint8Array> {
  const builder = new ReportPdfBuilder();
  return builder.build(report);
}
