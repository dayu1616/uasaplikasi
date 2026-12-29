'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BellRing,
  CalendarClock,
  Gauge,
  Info,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { ApiClientError, apiFetch, getErrorMessage, zodFieldErrors } from '@/lib/client';
import {
  BUFFER_PRESET_PERCENT,
  EXPIRY_PRESET_DAYS,
  bufferExampleFor,
  computeSettingsImpact,
  type SettingsImpactProductInput,
} from '@/lib/settings-impact';
import { settingsSchema } from '@/lib/validations';
import { formatDateOnly, formatNumber } from '@/lib/utils';
import type { AppSettingsDTO } from '@/types/stoqo';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';

const MAX_EXPIRY_LIST = 6;
const MAX_BUFFER_LIST = 5;

function clearKey(errors: Record<string, string>, key: string): Record<string, string> {
  if (!errors[key]) return errors;
  const next = { ...errors };
  delete next[key];
  return next;
}

function validRange(expiryText: string, bufferText: string): boolean {
  if (expiryText.trim() === '' || bufferText.trim() === '') return false;
  return settingsSchema.safeParse({
    expiryWarningDays: expiryText,
    safetyStockBufferPercent: bufferText,
  }).success;
}

/** Pesan langsung untuk nilai yang di luar rentang / bukan bilangan bulat. */
function expiryRangeIssue(text: string): string | null {
  if (text.trim() === '') return null;
  const value = Number(text);
  if (!Number.isFinite(value) || !Number.isInteger(value) || value < 1 || value > 90) {
    return 'Batas peringatan harus bilangan bulat 1–90 hari.';
  }
  return null;
}

function bufferRangeIssue(text: string): string | null {
  if (text.trim() === '') return null;
  const value = Number(text);
  if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0 || value > 50) {
    return 'Buffer harus bilangan bulat 0–50%.';
  }
  return null;
}

function OptionButton({
  active,
  onClick,
  children,
  disabled,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      disabled={disabled}
      className={
        'flex h-11 items-center justify-center gap-1 rounded-control border px-2 text-sm font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:pointer-events-none disabled:opacity-55 ' +
        (active
          ? 'border-primary bg-primary text-white shadow-primary'
          : 'border-line bg-white text-ink-2 hover:border-primary-100 hover:bg-primary-50 hover:text-primary-700')
      }
    >
      {children}
    </button>
  );
}

export function SystemSettingsCard({
  settings,
  products,
  historyProductCount,
}: {
  settings: AppSettingsDTO;
  products: SettingsImpactProductInput[];
  historyProductCount: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const [saved, setSaved] = useState<AppSettingsDTO>(settings);
  const [expiryText, setExpiryText] = useState(String(settings.expiryWarningDays));
  const [bufferText, setBufferText] = useState(String(settings.safetyStockBufferPercent));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Menyesuaikan tampilan setelah data halaman disegarkan (router.refresh) tanpa
  // menghapus ketikan yang sedang berlangsung saat pengguna mengedit.
  useEffect(() => {
    setSaved(settings);
    setExpiryText((current) => (current === String(saved.expiryWarningDays) ? String(settings.expiryWarningDays) : current));
    setBufferText((current) => (current === String(saved.safetyStockBufferPercent) ? String(settings.safetyStockBufferPercent) : current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.expiryWarningDays, settings.safetyStockBufferPercent]);

  const candidate: AppSettingsDTO | null = validRange(expiryText, bufferText)
    ? { expiryWarningDays: Number(expiryText), safetyStockBufferPercent: Number(bufferText) }
    : null;
  const expiryNumber = candidate?.expiryWarningDays ?? null;
  const bufferNumber = candidate?.safetyStockBufferPercent ?? null;

  const dirty = candidate
    ? candidate.expiryWarningDays !== saved.expiryWarningDays ||
      candidate.safetyStockBufferPercent !== saved.safetyStockBufferPercent
    : expiryText.trim() !== String(saved.expiryWarningDays) ||
      bufferText.trim() !== String(saved.safetyStockBufferPercent);

  const impact = useMemo(() => {
    if (!candidate) return null;
    return computeSettingsImpact(products, saved, candidate);
  }, [candidate, products, saved]);

  const expiryChanged = Boolean(candidate && candidate.expiryWarningDays !== saved.expiryWarningDays);
  const bufferChanged = Boolean(candidate && candidate.safetyStockBufferPercent !== saved.safetyStockBufferPercent);

  function applyExpiry(value: number) {
    setExpiryText(String(value));
    setErrors((current) => clearKey(current, 'expiryWarningDays'));
    setFormError(null);
  }

  function changeExpiry(raw: string) {
    setExpiryText(raw);
    setErrors((current) => clearKey(current, 'expiryWarningDays'));
    setFormError(null);
  }

  function applyBuffer(value: number) {
    setBufferText(String(value));
    setErrors((current) => clearKey(current, 'safetyStockBufferPercent'));
    setFormError(null);
  }

  function changeBuffer(raw: string) {
    setBufferText(raw);
    setErrors((current) => clearKey(current, 'safetyStockBufferPercent'));
    setFormError(null);
  }

  function resetChanges() {
    setExpiryText(String(saved.expiryWarningDays));
    setBufferText(String(saved.safetyStockBufferPercent));
    setErrors({});
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setFormError(null);

    const localErrors: Record<string, string> = {};
    if (expiryText.trim() === '') localErrors.expiryWarningDays = 'Batas peringatan kedaluwarsa wajib diisi.';
    if (bufferText.trim() === '') localErrors.safetyStockBufferPercent = 'Buffer stok pengaman wajib diisi.';
    const expiryIssue = expiryRangeIssue(expiryText);
    if (expiryIssue) localErrors.expiryWarningDays = expiryIssue;
    const bufferIssue = bufferRangeIssue(bufferText);
    if (bufferIssue) localErrors.safetyStockBufferPercent = bufferIssue;
    if (Object.keys(localErrors).length > 0) {
      setErrors(localErrors);
      return;
    }
    const parsed = settingsSchema.safeParse({
      expiryWarningDays: expiryText,
      safetyStockBufferPercent: bufferText,
    });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    if (
      parsed.data.expiryWarningDays === saved.expiryWarningDays &&
      parsed.data.safetyStockBufferPercent === saved.safetyStockBufferPercent
    ) {
      toast.info('Tidak ada perubahan pengaturan untuk disimpan.');
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      const result = await apiFetch<{
        settings: AppSettingsDTO;
        message: string;
      }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(parsed.data),
      });
      setSaved(result.settings);
      setExpiryText(String(result.settings.expiryWarningDays));
      setBufferText(String(result.settings.safetyStockBufferPercent));
      toast.success(result.message);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError && error.fields) setErrors(error.fields);
      setFormError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning" aria-hidden="true">
            <SlidersHorizontal className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-bold tracking-[-0.01em] text-ink">Pengaturan Sistem</h2>
            <p className="mt-0.5 text-sm text-ink-2">
              Atur kapan barang dianggap mendekati kedaluwarsa dan seberapa besar cadangan stok pengaman untuk prediksi.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-pill border border-warning-line bg-warning-soft px-2.5 py-1 text-2xs font-bold text-warning-700">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Khusus Admin Sistem
        </span>
      </div>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5 p-5">
        <FormError message={formError} />

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {/* Batas peringatan kedaluwarsa */}
          <section className="flex min-w-0 flex-col gap-3 rounded-panel border border-line bg-inset/50 p-4" aria-labelledby="setting-expiry-title">
            <div className="flex items-start gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary" aria-hidden="true">
                <CalendarClock className="h-[18px] w-[18px]" />
              </span>
              <div>
                <h3 id="setting-expiry-title" className="text-sm font-bold text-ink">
                  Batas Peringatan Kedaluwarsa
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-2">
                  Barang yang sisa masa simpannya sama dengan atau kurang dari batas ini diberi status{' '}
                  <span className="font-semibold text-ink">mendekati kedaluwarsa</span> dan memicu notifikasi.
                </p>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-ink-2">Pilihan cepat</p>
              <div className="grid grid-cols-4 gap-2" role="group" aria-label="Pilihan cepat batas peringatan kedaluwarsa">
                {EXPIRY_PRESET_DAYS.map((days) => (
                  <OptionButton
                    key={days}
                    active={expiryNumber === days}
                    onClick={() => applyExpiry(days)}
                    disabled={saving}
                  >
                    {days}
                    <span className="text-2xs font-semibold opacity-80">hari</span>
                  </OptionButton>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="setting-expiry" className="text-xs font-semibold text-ink-2">
                Atau masukkan angka sendiri (1–90 hari)
              </label>
              <div className="relative">
                <input
                  id="setting-expiry"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={90}
                  step={1}
                  value={expiryText}
                  onChange={(event) => changeExpiry(event.target.value)}
                  aria-invalid={Boolean(errors.expiryWarningDays)}
                  aria-describedby={errors.expiryWarningDays ? 'setting-expiry-error' : undefined}
                  className="field-input pr-16 tabular"
                  disabled={saving}
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-3">
                  hari
                </span>
              </div>
              {errors.expiryWarningDays ? (
                <p id="setting-expiry-error" role="alert" className="text-xs font-medium text-danger-700">
                  {errors.expiryWarningDays}
                </p>
              ) : (
                <p className="text-2xs leading-relaxed text-ink-3">
                  Contoh: batas 14 hari berarti barang yang kedaluwarsa dalam 14 hari ke depan sudah diperingatkan.
                </p>
              )}
            </div>
          </section>

          {/* Buffer stok pengaman */}
          <section className="flex min-w-0 flex-col gap-3 rounded-panel border border-line bg-inset/50 p-4" aria-labelledby="setting-buffer-title">
            <div className="flex items-start gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent" aria-hidden="true">
                <Gauge className="h-[18px] w-[18px]" />
              </span>
              <div>
                <h3 id="setting-buffer-title" className="text-sm font-bold text-ink">
                  Buffer Stok Pengaman
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-2">
                  Tambahan persentase pada stok pengaman prediksi untuk mengantisipasi ketidakpastian permintaan.
                </p>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-ink-2">Pilihan cepat</p>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Pilihan cepat buffer stok pengaman">
                {BUFFER_PRESET_PERCENT.map((percent) => (
                  <OptionButton
                    key={percent}
                    active={bufferNumber === percent}
                    onClick={() => applyBuffer(percent)}
                    disabled={saving}
                  >
                    {percent}%
                  </OptionButton>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="setting-buffer" className="text-xs font-semibold text-ink-2">
                Atau masukkan angka sendiri (0–50%)
              </label>
              <div className="relative">
                <input
                  id="setting-buffer"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={50}
                  step={1}
                  value={bufferText}
                  onChange={(event) => changeBuffer(event.target.value)}
                  aria-invalid={Boolean(errors.safetyStockBufferPercent)}
                  aria-describedby={errors.safetyStockBufferPercent ? 'setting-buffer-error' : 'setting-buffer-example'}
                  className="field-input pr-12 tabular"
                  disabled={saving}
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-3">%</span>
              </div>
              {errors.safetyStockBufferPercent ? (
                <p id="setting-buffer-error" role="alert" className="text-xs font-medium text-danger-700">
                  {errors.safetyStockBufferPercent}
                </p>
              ) : null}
            </div>

            <div id="setting-buffer-example" className="rounded-panel border border-line bg-white p-3">
              <p className="text-2xs font-bold uppercase tracking-[0.06em] text-ink-3">Contoh sederhana</p>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-2">
                Jika stok pengaman dasar 100 unit, buffer menambah jumlahnya menjadi:
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {BUFFER_PRESET_PERCENT.map((percent) => {
                  const example = bufferExampleFor(percent, 100);
                  const highlighted = bufferNumber === percent;
                  return (
                    <div
                      key={percent}
                      className={
                        'rounded-control border px-2 py-1.5 text-center transition-colors ' +
                        (highlighted ? 'border-primary-100 bg-primary-50' : 'border-line bg-inset/60')
                      }
                    >
                      <p className={'text-2xs font-bold ' + (highlighted ? 'text-primary-700' : 'text-ink-3')}>{percent}%</p>
                      <p className="text-sm font-bold text-ink tabular">{example.total} unit</p>
                      <p className="text-2xs text-ink-3 tabular">+{example.extra} unit</p>
                    </div>
                  );
                })}
              </div>
              {bufferNumber !== null && !(BUFFER_PRESET_PERCENT as readonly number[]).includes(bufferNumber) ? (
                <p className="mt-2 text-2xs leading-relaxed text-ink-2">
                  Dengan pilihan Anda saat ini ({bufferNumber}%): stok pengaman dasar 100 unit menjadi{' '}
                  <span className="font-bold text-ink tabular">{bufferExampleFor(bufferNumber, 100).total} unit</span>.
                </p>
              ) : null}
              <p className="mt-2 text-2xs leading-relaxed text-ink-3">
                Angka dasar tiap barang berbeda, mengikuti riwayat penjualan dan waktu kirim supplier.
              </p>
            </div>
          </section>
        </div>

        {/* Ringkasan perubahan */}
        <section className="overflow-hidden rounded-panel border border-line bg-white" aria-labelledby="setting-summary-title">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-inset/60 px-4 py-3">
            <h3 id="setting-summary-title" className="text-sm font-bold text-ink">
              Ringkasan Perubahan
            </h3>
            {dirty ? (
              <Badge tone="warning" withDot>
                Ada perubahan belum disimpan
              </Badge>
            ) : (
              <Badge tone="neutral" withDot>
                Belum ada perubahan
              </Badge>
            )}
          </div>

          <div className="flex flex-col gap-4 p-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-panel border border-line bg-inset/40 px-3.5 py-2.5">
                <p className="text-2xs font-semibold uppercase tracking-[0.06em] text-ink-3">Batas kedaluwarsa</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm font-bold tabular">
                  <span className={expiryChanged ? 'text-ink-3 line-through decoration-ink-3/50' : 'text-ink'}>
                    {saved.expiryWarningDays} hari
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
                  <span className={expiryChanged ? 'text-primary-700' : 'text-ink'}>
                    {expiryNumber !== null ? `${expiryNumber} hari` : '—'}
                  </span>
                  {expiryChanged && expiryNumber !== null ? (
                    <span
                      className={
                        'inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-2xs font-bold ' +
                        (expiryNumber > saved.expiryWarningDays
                          ? 'bg-warning-soft text-warning-700'
                          : 'bg-success-soft text-success-700')
                      }
                    >
                      {expiryNumber > saved.expiryWarningDays ? (
                        <TrendingUp className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <TrendingDown className="h-3 w-3" aria-hidden="true" />
                      )}
                      {expiryNumber > saved.expiryWarningDays ? '+' : ''}
                      {expiryNumber - saved.expiryWarningDays} hari
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="rounded-panel border border-line bg-inset/40 px-3.5 py-2.5">
                <p className="text-2xs font-semibold uppercase tracking-[0.06em] text-ink-3">Buffer stok pengaman</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm font-bold tabular">
                  <span className={bufferChanged ? 'text-ink-3 line-through decoration-ink-3/50' : 'text-ink'}>
                    {saved.safetyStockBufferPercent}%
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
                  <span className={bufferChanged ? 'text-primary-700' : 'text-ink'}>
                    {bufferNumber !== null ? `${bufferNumber}%` : '—'}
                  </span>
                  {bufferChanged && bufferNumber !== null ? (
                    <span
                      className={
                        'inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-2xs font-bold ' +
                        (bufferNumber > saved.safetyStockBufferPercent
                          ? 'bg-warning-soft text-warning-700'
                          : 'bg-success-soft text-success-700')
                      }
                    >
                      {bufferNumber > saved.safetyStockBufferPercent ? (
                        <TrendingUp className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <TrendingDown className="h-3 w-3" aria-hidden="true" />
                      )}
                      {bufferNumber > saved.safetyStockBufferPercent ? '+' : ''}
                      {bufferNumber - saved.safetyStockBufferPercent} poin
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {!candidate ? (
              <p className="flex items-start gap-2 rounded-panel border border-warning-line bg-warning-soft/60 px-3.5 py-2.5 text-xs leading-relaxed text-warning-700">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Lengkapi angka yang valid terlebih dahulu untuk melihat perbandingan dan dampaknya.
              </p>
            ) : !dirty ? (
              <p className="flex items-start gap-2 rounded-panel border border-line bg-inset/60 px-3.5 py-2.5 text-xs leading-relaxed text-ink-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
                <span>
                  Pengaturan tersimpan saat ini:{' '}
                  <span className="font-semibold text-ink">
                    peringatan {saved.expiryWarningDays} hari · buffer {saved.safetyStockBufferPercent}%
                  </span>
                  . Ubah salah satu nilai di atas untuk melihat perbandingan sebelum dan sesudahnya.
                </span>
              </p>
            ) : (
              <div className="flex flex-col gap-3" aria-live="polite">
                {/* Dampak batas kedaluwarsa */}
                {expiryChanged && impact ? (
                  <div className="rounded-panel border border-line bg-inset/40 p-3.5">
                    <div className="flex items-start gap-2">
                      <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-ink">Dampak pada peringatan kedaluwarsa</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-ink-2">
                          Produk bersisa stok yang berstatus mendekati kedaluwarsa:{' '}
                          <span className="font-semibold text-ink tabular">
                            {impact.expiryBeforeCount} → {impact.expiryAfterCount} produk
                          </span>
                          .
                          {impact.expiryNewlyWarned.length > 0
                            ? ` ${impact.expiryNewlyWarned.length} produk baru akan masuk peringatan dan memicu notifikasi.`
                            : ''}
                          {impact.expiryNoLongerWarned.length > 0
                            ? ` ${impact.expiryNoLongerWarned.length} produk tidak lagi masuk peringatan.`
                            : ''}
                          {impact.expiryNewlyWarned.length === 0 && impact.expiryNoLongerWarned.length === 0
                            ? ' Tidak ada produk yang berubah status peringatannya.'
                            : ''}
                        </p>
                        {impact.expiryNewlyWarned.length > 0 ? (
                          <div className="mt-2">
                            <p className="text-2xs font-bold uppercase tracking-[0.06em] text-ink-3">Baru masuk peringatan</p>
                            <ul className="mt-1.5 flex flex-col gap-1.5">
                              {impact.expiryNewlyWarned.slice(0, MAX_EXPIRY_LIST).map((product) => (
                                <li
                                  key={product.id}
                                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-control border border-line bg-white px-3 py-2"
                                >
                                  <span className="min-w-0 text-xs font-semibold text-ink">
                                    {product.name}
                                    <span className="ml-1.5 font-normal text-ink-3">{product.sku}</span>
                                  </span>
                                  <span className="text-2xs text-ink-2 tabular">
                                    kedaluwarsa {formatDateOnly(product.expiryDate)} ·{' '}
                                    {product.daysToExpiry === 0 ? 'hari ini' : `${product.daysToExpiry} hari lagi`} · sisa{' '}
                                    {formatNumber(product.quantity)} {product.unit}
                                  </span>
                                </li>
                              ))}
                            </ul>
                            {impact.expiryNewlyWarned.length > MAX_EXPIRY_LIST ? (
                              <p className="mt-1.5 text-2xs text-ink-3">
                                dan {impact.expiryNewlyWarned.length - MAX_EXPIRY_LIST} produk lainnya.
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                        {impact.expiryNoLongerWarned.length > 0 ? (
                          <div className="mt-2">
                            <p className="text-2xs font-bold uppercase tracking-[0.06em] text-ink-3">Tidak lagi masuk peringatan</p>
                            <ul className="mt-1.5 flex flex-col gap-1.5">
                              {impact.expiryNoLongerWarned.slice(0, MAX_EXPIRY_LIST).map((product) => (
                                <li
                                  key={product.id}
                                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-control border border-line bg-white px-3 py-2"
                                >
                                  <span className="min-w-0 text-xs font-semibold text-ink">
                                    {product.name}
                                    <span className="ml-1.5 font-normal text-ink-3">{product.sku}</span>
                                  </span>
                                  <span className="text-2xs text-ink-2 tabular">
                                    kedaluwarsa {formatDateOnly(product.expiryDate)} · {product.daysToExpiry} hari lagi
                                  </span>
                                </li>
                              ))}
                            </ul>
                            {impact.expiryNoLongerWarned.length > MAX_EXPIRY_LIST ? (
                              <p className="mt-1.5 text-2xs text-ink-3">
                                dan {impact.expiryNoLongerWarned.length - MAX_EXPIRY_LIST} produk lainnya.
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* Dampak buffer */}
                {bufferChanged && impact ? (
                  <div className="rounded-panel border border-line bg-inset/40 p-3.5">
                    <div className="flex items-start gap-2">
                      <Gauge className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-ink">Dampak pada perhitungan stok pengaman</p>
                        {impact.bufferChanged.length > 0 ? (
                          <>
                            <p className="mt-0.5 text-xs leading-relaxed text-ink-2">
                              Stok pengaman{' '}
                              <span className="font-semibold text-ink tabular">{impact.bufferChanged.length}</span> produk berubah
                              {impact.safetyDeltaTotal !== 0 ? (
                                <>
                                  {' '}
                                  (total{' '}
                                  <span className="font-semibold text-ink tabular">
                                    {impact.safetyDeltaTotal > 0 ? '+' : ''}
                                    {formatNumber(impact.safetyDeltaTotal)} unit
                                  </span>
                                  )
                                </>
                              ) : null}
                              . Rekomendasi pesan berubah{' '}
                              <span className="font-semibold text-ink tabular">
                                {impact.recommendedDeltaTotal > 0 ? '+' : ''}
                                {formatNumber(impact.recommendedDeltaTotal)} unit
                              </span>{' '}
                              setelah perubahan ini. Perubahan juga terlihat di halaman Prediksi Stok.
                            </p>
                            <ul className="mt-2 flex flex-col gap-1.5">
                              {impact.bufferChanged.slice(0, MAX_BUFFER_LIST).map((product) => (
                                <li
                                  key={product.id}
                                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-control border border-line bg-white px-3 py-2"
                                >
                                  <span className="min-w-0 text-xs font-semibold text-ink">
                                    {product.name}
                                    <span className="ml-1.5 font-normal text-ink-3">{product.sku}</span>
                                  </span>
                                  <span className="text-2xs text-ink-2 tabular">
                                    stok pengaman {formatNumber(product.safetyBefore)} →{' '}
                                    <span className="font-bold text-ink">{formatNumber(product.safetyAfter)}</span> {product.unit} ·
                                    rekomendasi {formatNumber(product.recommendedBefore)} →{' '}
                                    <span className="font-bold text-ink">{formatNumber(product.recommendedAfter)}</span> {product.unit}
                                  </span>
                                </li>
                              ))}
                            </ul>
                            {impact.bufferChanged.length > MAX_BUFFER_LIST ? (
                              <p className="mt-1.5 text-2xs text-ink-3">
                                dan {impact.bufferChanged.length - MAX_BUFFER_LIST} produk lainnya. Lihat lengkapnya di halaman Prediksi
                                Stok setelah disimpan.
                              </p>
                            ) : null}
                          </>
                        ) : (
                          <p className="mt-0.5 text-xs leading-relaxed text-ink-2">
                            Tidak ada stok pengaman produk yang berubah pada perubahan ini. Perhitungan memakai riwayat penjualan{' '}
                            {historyProductCount} produk yang tersedia.
                          </p>
                        )}
                        <p className="mt-2 text-2xs leading-relaxed text-ink-3">
                          Rumus tetap: 1,65 × simpangan baku penjualan × √waktu kirim × (1 + buffer).
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-xs text-ink-3">
            {dirty
              ? 'Perubahan belum disimpan. Tekan Simpan Pengaturan agar berlaku untuk Prediksi Stok dan Notifikasi.'
              : `Tersimpan: peringatan ${saved.expiryWarningDays} hari · buffer ${saved.safetyStockBufferPercent}%.`}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" disabled={!dirty || saving} onClick={resetChanges}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Batalkan Perubahan
            </Button>
            <Button type="submit" loading={saving} disabled={!dirty}>
              {!saving ? <Save className="h-4 w-4" aria-hidden="true" /> : null}
              Simpan Pengaturan
            </Button>
          </div>
        </div>
      </form>
    </Card>
  );
}
