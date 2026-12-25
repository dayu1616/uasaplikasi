import type { ReportRange } from '@/types/stoqo';
import {
  addDays,
  formatDateOnly,
  formatDateRangeLabel,
  isValidDayKey,
  parseDayKey,
  todayUtc,
} from '@/lib/utils';

export type ReportRangeResult =
  | { ok: true; range: ReportRange; from: Date; to: Date }
  | { ok: false; error: string; fields: Record<string, string> };

const MAX_RANGE_DAYS = 366;

/**
 * Memvalidasi parameter `from` & `to` (YYYY-MM-DD).
 * Bila keduanya kosong, gunakan 30 hari terakhir.
 */
export function parseReportRange(fromInput?: string | null, toInput?: string | null): ReportRangeResult {
  const hasFrom = typeof fromInput === 'string' && fromInput.trim() !== '';
  const hasTo = typeof toInput === 'string' && toInput.trim() !== '';

  let fromKey: string;
  let toKey: string;

  if (!hasFrom && !hasTo) {
    const today = todayUtc();
    toKey = today.toISOString().slice(0, 10);
    fromKey = addDays(today, -29).toISOString().slice(0, 10);
  } else {
    const fields: Record<string, string> = {};
    if (hasFrom && !isValidDayKey(fromInput)) fields.from = 'Tanggal mulai tidak valid. Gunakan format YYYY-MM-DD.';
    if (hasTo && !isValidDayKey(toInput)) fields.to = 'Tanggal akhir tidak valid. Gunakan format YYYY-MM-DD.';

    if (Object.keys(fields).length > 0) {
      return { ok: false, error: 'Periksa kembali rentang tanggal yang dipilih.', fields };
    }

    const today = todayUtc();
    fromKey = hasFrom ? (fromInput as string) : toKeyOrDefault(toInput, today, -29);
    toKey = hasTo ? (toInput as string) : fromKey || today.toISOString().slice(0, 10);

    // Bila hanya `from` yang diisi, `to` = hari ini; bila hanya `to`, `from` = 29 hari sebelumnya.
    if (!hasTo) toKey = today.toISOString().slice(0, 10);
    if (!hasFrom) fromKey = addDays(parseDayKey(toKey), -29).toISOString().slice(0, 10);
  }

  if (fromKey > toKey) {
    return {
      ok: false,
      error: 'Tanggal mulai tidak boleh melewati tanggal akhir.',
      fields: { from: 'Tanggal mulai harus sebelum atau sama dengan tanggal akhir.' },
    };
  }

  const from = parseDayKey(fromKey);
  const to = parseDayKey(toKey);
  const days = Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;

  if (days > MAX_RANGE_DAYS) {
    return {
      ok: false,
      error: `Rentang laporan maksimal ${MAX_RANGE_DAYS} hari.`,
      fields: { from: `Pilih rentang maksimal ${MAX_RANGE_DAYS} hari.` },
    };
  }

  return {
    ok: true,
    from,
    to,
    range: {
      fromKey,
      toKey,
      fromLabel: formatDateOnly(from),
      toLabel: formatDateOnly(to),
      rangeLabel: formatDateRangeLabel(from, to),
      days,
    },
  };
}

function toKeyOrDefault(value: string | null | undefined, today: Date, offset: number): string {
  if (isValidDayKey(value)) return value;
  return addDays(today, offset).toISOString().slice(0, 10);
}
