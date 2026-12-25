'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDownToLine, ArrowRight, ArrowUpFromLine, Save, ShoppingBag, SlidersHorizontal } from 'lucide-react';
import { ApiClientError, apiFetch, getErrorMessage, zodFieldErrors } from '@/lib/client';
import { stockMovementSchema } from '@/lib/validations';
import { STOCK_MODE_LABEL } from '@/lib/orders';
import { cn, formatNumber, formatSignedNumber } from '@/lib/utils';
import type { ProductDTO, ProductDetailDTO } from '@/types/stoqo';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/field';

type Mode = 'IN' | 'OUT' | 'SALE' | 'ADJUST';

const MODES: {
  value: Mode;
  icon: typeof ArrowDownToLine;
  desc: string;
  qtyLabel: string;
  notePlaceholder: string;
  noteHint?: string;
  showReference: boolean;
  accent: string;
}[] = [
  {
    value: 'IN',
    icon: ArrowDownToLine,
    desc: 'Barang diterima di gudang atau retur layak jual.',
    qtyLabel: 'Jumlah masuk',
    notePlaceholder: 'Contoh: Penerimaan dari supplier',
    showReference: true,
    accent: 'border-success-line bg-success-soft text-success-700',
  },
  {
    value: 'OUT',
    icon: ArrowUpFromLine,
    desc: 'Barang keluar, rusak, atau ditarik dari rak.',
    qtyLabel: 'Jumlah keluar',
    notePlaceholder: 'Contoh: Barang rusak ditarik dari rak',
    showReference: true,
    accent: 'border-warning-line bg-warning-soft text-warning-700',
  },
  {
    value: 'SALE',
    icon: ShoppingBag,
    desc: 'Penjualan tercatat di laporan & prediksi.',
    qtyLabel: 'Jumlah terjual',
    notePlaceholder: 'Penjualan harian',
    showReference: true,
    accent: 'border-accent-100 bg-accent-50 text-accent-600',
  },
  {
    value: 'ADJUST',
    icon: SlidersHorizontal,
    desc: 'Koreksi stok hasil opname atau selisih catatan.',
    qtyLabel: 'Jumlah stok baru',
    notePlaceholder: 'Contoh: Hasil stok opname mingguan',
    noteHint: 'Wajib diisi, minimal 3 karakter.',
    showReference: false,
    accent: 'border-primary-100 bg-primary-50 text-primary-700',
  },
];

export function StockMovementDialog({
  open,
  onClose,
  product,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  product: ProductDTO | null;
  onSuccess: (message: string, product: ProductDetailDTO) => void | Promise<void>;
}) {
  const [mode, setMode] = useState<Mode>('IN');
  const [quantity, setQuantity] = useState('');
  const [newStock, setNewStock] = useState('');
  const [note, setNote] = useState('');
  const [reference, setReference] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !product) return;
    setMode('IN');
    setQuantity('');
    setNewStock(String(product.quantity));
    setNote('');
    setReference('');
    setErrors({});
    setFormError(null);
    setSubmitting(false);
  }, [open, product]);

  if (!product) return null;

  const active = MODES.find((item) => item.value === mode)!;
  const qtyNumber = Number(quantity);
  const newStockNumber = Number(newStock);
  let previewAfter: number | null = null;
  let previewInvalid = false;
  if (mode === 'IN' && quantity.trim() !== '' && Number.isFinite(qtyNumber)) previewAfter = product.quantity + Math.max(0, Math.trunc(qtyNumber));
  if (mode === 'OUT' && quantity.trim() !== '' && Number.isFinite(qtyNumber)) {
    previewAfter = product.quantity - Math.trunc(qtyNumber);
    previewInvalid = previewAfter < 0;
  }
  if (mode === 'SALE' && quantity.trim() !== '' && Number.isFinite(qtyNumber)) {
    previewAfter = product.quantity - Math.trunc(qtyNumber);
    previewInvalid = previewAfter < 0;
  }
  if (mode === 'ADJUST' && newStock.trim() !== '' && Number.isFinite(newStockNumber)) previewAfter = Math.trunc(newStockNumber);

  function selectMode(next: Mode) {
    setMode(next);
    setErrors({});
    setFormError(null);
    if (next === 'ADJUST') {
      setNewStock(String(product!.quantity));
      setQuantity('');
    } else {
      setQuantity('');
      setNewStock(String(product!.quantity));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !product) return;

    const payload = {
      mode,
      quantity: mode === 'ADJUST' ? undefined : quantity.trim() === '' ? undefined : quantity,
      newStock: mode === 'ADJUST' ? (newStock.trim() === '' ? undefined : newStock) : undefined,
      note: note.trim() === '' ? undefined : note.trim(),
      reference: mode === 'ADJUST' || reference.trim() === '' ? undefined : reference.trim(),
    };
    const parsed = stockMovementSchema.safeParse(payload);
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      setFormError(null);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const result = await apiFetch<{ product: ProductDetailDTO; message: string }>(`/api/products/${product.id}/stock`, {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      await onSuccess(result.message, result.product);
    } catch (error) {
      if (error instanceof ApiClientError) {
        const fields = error.fields ?? {};
        const fieldKeys = Object.keys(fields).filter((key) => key !== '_form');
        setErrors(fields);
        setFormError(fieldKeys.length > 0 ? null : error.message);
      } else {
        setFormError(getErrorMessage(error));
      }
      setSubmitting(false);
    }
  }

  const ActiveIcon = active.icon;

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next && !submitting) onClose();
      }}
      title={STOCK_MODE_LABEL[mode]}
      description={
        <>
          <span className="font-semibold text-ink">{product.name}</span> · Stok saat ini{' '}
          <span className="font-semibold text-ink tabular">
            {formatNumber(product.quantity)} {product.unit}
          </span>
        </>
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <Button type="submit" form="stock-movement-form" loading={submitting}>
            {!submitting ? <Save className="h-4 w-4" aria-hidden="true" /> : null}
            Simpan {STOCK_MODE_LABEL[mode]}
          </Button>
        </>
      }
    >
      <form id="stock-movement-form" onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <FormError message={formError} />

        <div role="group" aria-label="Jenis pergerakan stok" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {MODES.map((item) => {
            const Icon = item.icon;
            const selected = item.value === mode;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => selectMode(item.value)}
                aria-pressed={selected}
                disabled={submitting}
                className={cn(
                  'flex flex-col items-center gap-1.5 rounded-panel border px-2 py-2.5 text-center text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/25',
                  selected
                    ? 'border-primary bg-primary-50 text-primary-700 shadow-[0_0_0_1px_rgba(87,69,217,0.35)]'
                    : 'border-line bg-white text-ink-2 hover:border-line-strong hover:bg-inset'
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {STOCK_MODE_LABEL[item.value]}
              </button>
            );
          })}
        </div>

        <div className={cn('flex items-start gap-2.5 rounded-panel border px-3.5 py-3 text-sm', active.accent)}>
          <ActiveIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="leading-relaxed">{active.desc}</p>
        </div>

        <Field label={active.qtyLabel} htmlFor="stock-quantity" error={errors.quantity ?? errors.newStock} required>
          <input
            id="stock-quantity"
            className="field-input tabular"
            type="number"
            inputMode="numeric"
            min={mode === 'ADJUST' ? 0 : 1}
            step={1}
            value={mode === 'ADJUST' ? newStock : quantity}
            onChange={(event) => {
              if (mode === 'ADJUST') {
                setNewStock(event.target.value);
                if (errors.newStock) setErrors((current) => ({ ...current, newStock: '' }));
              } else {
                setQuantity(event.target.value);
                if (errors.quantity) setErrors((current) => ({ ...current, quantity: '' }));
              }
            }}
            placeholder={mode === 'ADJUST' ? '0' : '0'}
            aria-invalid={Boolean(errors.quantity ?? errors.newStock)}
            disabled={submitting}
            autoFocus
          />
        </Field>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-line bg-inset px-4 py-3">
          <div>
            <p className="text-xs font-semibold text-ink-2">Stok saat ini</p>
            <p className="text-lg font-extrabold text-ink tabular">
              {formatNumber(product.quantity)} <span className="text-sm font-semibold text-ink-3">{product.unit}</span>
            </p>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
          <div className="text-right">
            <p className="text-xs font-semibold text-ink-2">Stok setelah dicatat</p>
            <p
              className={cn(
                'text-lg font-extrabold tabular',
                previewAfter === null ? 'text-ink-3' : previewInvalid ? 'text-danger' : previewAfter === 0 ? 'text-danger' : 'text-primary-700'
              )}
            >
              {previewAfter === null ? '—' : previewInvalid ? 'Melebihi stok' : `${formatNumber(previewAfter)} ${product.unit}`}
            </p>
          </div>
        </div>
        {previewAfter !== null && !previewInvalid && (mode === 'OUT' || mode === 'SALE') && previewAfter === 0 ? (
          <p className="text-xs font-semibold text-danger-700">
            Stok akan menjadi 0 dan sistem mencatat kejadian stok habis.
          </p>
        ) : null}

        <Field
          label={mode === 'ADJUST' ? 'Alasan penyesuaian' : 'Catatan'}
          htmlFor="stock-note"
          error={errors.note}
          hint={mode === 'ADJUST' ? active.noteHint : 'Opsional. Bila dikosongkan, sistem memakai catatan bawaan.'}
          required={mode === 'ADJUST'}
        >
          <input
            id="stock-note"
            className="field-input"
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              if (errors.note) setErrors((current) => ({ ...current, note: '' }));
            }}
            placeholder={active.notePlaceholder}
            maxLength={200}
            aria-invalid={Boolean(errors.note)}
            disabled={submitting}
          />
        </Field>

        {active.showReference ? (
          <Field
            label={mode === 'SALE' ? 'Referensi penjualan' : 'Nomor referensi'}
            htmlFor="stock-reference"
            error={errors.reference}
            hint={
              mode === 'SALE'
                ? 'Opsional. Bila kosong, sistem memakai “Penjualan toko”.'
                : 'Opsional. Contoh: nomor surat jalan atau nomor dokumen.'
            }
          >
            <input
              id="stock-reference"
              className="field-input"
              value={reference}
              onChange={(event) => {
                setReference(event.target.value);
                if (errors.reference) setErrors((current) => ({ ...current, reference: '' }));
              }}
              placeholder={mode === 'SALE' ? 'Penjualan toko' : mode === 'IN' ? 'SJ-20260101-001' : 'Nomor dokumen'}
              maxLength={60}
              aria-invalid={Boolean(errors.reference)}
              disabled={submitting}
            />
          </Field>
        ) : null}

        {mode === 'ADJUST' && newStock.trim() !== '' && Number.isFinite(newStockNumber) && Math.trunc(newStockNumber) !== product.quantity ? (
          <p className="text-xs font-medium text-ink-2">
            Selisih yang dicatat:{' '}
            <span className="font-bold text-ink tabular">
              {formatSignedNumber(Math.trunc(newStockNumber) - product.quantity)} {product.unit}
            </span>
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
