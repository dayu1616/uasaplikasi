'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { ApiClientError, apiFetch, getErrorMessage, zodFieldErrors } from '@/lib/client';
import { productSchema } from '@/lib/validations';
import { addDays, dayKey, todayUtc } from '@/lib/utils';
import type { CategoryDTO, ProductDetailDTO, ProductDTO, SupplierDTO } from '@/types/stoqo';
import { Drawer } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Field, FormError, FormGrid, FormSection } from '@/components/ui/field';

const COMMON_UNITS = ['pcs', 'pack', 'bungkus', 'botol', 'kaleng', 'kotak', 'cup', 'karung', 'pouch', 'batang', 'kg', 'liter', 'lembar'];

interface FormState {
  name: string;
  sku: string;
  categoryId: string;
  supplierId: string;
  unit: string;
  price: string;
  stock: string;
  minStock: string;
  maxStock: string;
  expiryDate: string;
  location: string;
  description: string;
}

function defaultExpiry(): string {
  return dayKey(addDays(todayUtc(), 180));
}

export function ProductFormDrawer({
  open,
  onClose,
  product,
  categories,
  suppliers,
  expiryWarningDays,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  product: ProductDTO | null;
  categories: CategoryDTO[];
  suppliers: SupplierDTO[];
  expiryWarningDays: number;
  onSaved: (product: ProductDetailDTO, message: string) => void | Promise<void>;
}) {
  const isEdit = Boolean(product);
  const [values, setValues] = useState<FormState>({
    name: '',
    sku: '',
    categoryId: '',
    supplierId: '',
    unit: 'pcs',
    price: '',
    stock: '0',
    minStock: '10',
    maxStock: '100',
    expiryDate: defaultExpiry(),
    location: 'Gudang Utama - Rak A1',
    description: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (product) {
      setValues({
        name: product.name,
        sku: product.sku,
        categoryId: product.categoryId,
        supplierId: product.supplierId,
        unit: product.unit,
        price: String(product.price),
        stock: String(product.quantity),
        minStock: String(product.minStock),
        maxStock: String(product.maxStock),
        expiryDate: product.expiryDate ?? '',
        location: product.location ?? '',
        description: product.description ?? '',
      });
    } else {
      setValues({
        name: '',
        sku: '',
        categoryId: categories[0]?.id ?? '',
        supplierId: suppliers[0]?.id ?? '',
        unit: 'pcs',
        price: '',
        stock: '0',
        minStock: '10',
        maxStock: '100',
        expiryDate: defaultExpiry(),
        location: 'Gudang Utama - Rak A1',
        description: '',
      });
    }
    setErrors({});
    setFormError(null);
    setSubmitting(false);
  }, [open, product, categories, suppliers]);

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: '' }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const parsed = productSchema.safeParse({
      name: values.name,
      sku: values.sku,
      categoryId: values.categoryId,
      supplierId: values.supplierId,
      unit: values.unit,
      price: values.price,
      stock: values.stock,
      minStock: values.minStock,
      maxStock: values.maxStock,
      expiryDate: values.expiryDate,
      location: values.location,
      description: values.description,
    });

    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      setFormError(null);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const result = isEdit
        ? await apiFetch<{ product: ProductDetailDTO; message: string }>(`/api/products/${product!.id}`, {
            method: 'PATCH',
            body: JSON.stringify(parsed.data),
          })
        : await apiFetch<{ product: ProductDetailDTO; message: string }>('/api/products', {
            method: 'POST',
            body: JSON.stringify(parsed.data),
          });
      await onSaved(result.product, result.message);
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

  const stockDelta = isEdit && product ? Number(values.stock) - product.quantity : null;

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (!next && !submitting) onClose();
      }}
      title={isEdit ? 'Edit Barang' : 'Tambah Barang'}
      description={
        isEdit
          ? 'Perbarui informasi barang. Perubahan jumlah stok otomatis dicatat sebagai penyesuaian stok.'
          : 'Lengkapi data barang baru. Stok awal di atas 0 akan dicatat sebagai barang masuk.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <Button type="submit" form="product-form" loading={submitting}>
            {!submitting ? <Save className="h-4 w-4" aria-hidden="true" /> : null}
            {isEdit ? 'Simpan Perubahan' : 'Simpan Barang'}
          </Button>
        </>
      }
    >
      <form id="product-form" onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        <FormError message={formError} />

        <FormSection title="Informasi Barang">
          <div className="flex flex-col gap-4">
            <Field label="Nama barang" htmlFor="product-name" error={errors.name} required>
              <input
                id="product-name"
                className="field-input"
                value={values.name}
                onChange={(event) => setField('name', event.target.value)}
                placeholder="Contoh: Susu UHT Full Cream 1 L"
                maxLength={100}
                aria-invalid={Boolean(errors.name)}
                disabled={submitting}
                autoFocus
              />
            </Field>
            <FormGrid>
              <Field label="Kode barang (SKU)" htmlFor="product-sku" error={errors.sku} hint="Huruf, angka, dan tanda hubung. Contoh: SUSU-1L" required>
                <input
                  id="product-sku"
                  className="field-input uppercase"
                  value={values.sku}
                  onChange={(event) => setField('sku', event.target.value.toUpperCase())}
                  placeholder="SUSU-1L"
                  maxLength={24}
                  aria-invalid={Boolean(errors.sku)}
                  disabled={submitting}
                />
              </Field>
              <Field label="Satuan" htmlFor="product-unit" error={errors.unit} required>
                <input
                  id="product-unit"
                  className="field-input"
                  list="product-unit-options"
                  value={values.unit}
                  onChange={(event) => setField('unit', event.target.value)}
                  placeholder="pcs"
                  maxLength={12}
                  aria-invalid={Boolean(errors.unit)}
                  disabled={submitting}
                />
                <datalist id="product-unit-options">
                  {Array.from(new Set(COMMON_UNITS)).map((unit) => (
                    <option key={unit} value={unit} />
                  ))}
                </datalist>
              </Field>
            </FormGrid>
            <FormGrid>
              <Field label="Kategori" htmlFor="product-category" error={errors.categoryId} required>
                <select
                  id="product-category"
                  className="field-input"
                  value={values.categoryId}
                  onChange={(event) => setField('categoryId', event.target.value)}
                  aria-invalid={Boolean(errors.categoryId)}
                  disabled={submitting}
                >
                  <option value="">Pilih kategori</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Supplier"
                htmlFor="product-supplier"
                error={errors.supplierId}
                hint={
                  suppliers.find((supplier) => supplier.id === values.supplierId)
                    ? `Waktu kirim ${suppliers.find((supplier) => supplier.id === values.supplierId)!.leadTimeDays} hari.`
                    : undefined
                }
                required
              >
                <select
                  id="product-supplier"
                  className="field-input"
                  value={values.supplierId}
                  onChange={(event) => setField('supplierId', event.target.value)}
                  aria-invalid={Boolean(errors.supplierId)}
                  disabled={submitting}
                >
                  <option value="">Pilih supplier</option>
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name} ({supplier.leadTimeDays} hari)
                    </option>
                  ))}
                </select>
              </Field>
            </FormGrid>
            <Field label="Deskripsi" htmlFor="product-description" error={errors.description} hint="Opsional, maksimal 300 karakter.">
              <textarea
                id="product-description"
                className="field-input h-auto min-h-[80px] resize-y py-2.5"
                value={values.description}
                onChange={(event) => setField('description', event.target.value)}
                placeholder="Keterangan singkat mengenai barang"
                maxLength={300}
                rows={3}
                aria-invalid={Boolean(errors.description)}
                disabled={submitting}
              />
            </Field>
          </div>
        </FormSection>

        <FormSection title="Harga & Stok">
          <div className="flex flex-col gap-4">
            <FormGrid>
              <Field label="Harga jual (Rp)" htmlFor="product-price" error={errors.price} required>
                <input
                  id="product-price"
                  className="field-input"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={500}
                  value={values.price}
                  onChange={(event) => setField('price', event.target.value)}
                  placeholder="0"
                  aria-invalid={Boolean(errors.price)}
                  disabled={submitting}
                />
              </Field>
              <Field
                label="Jumlah stok"
                htmlFor="product-stock"
                error={errors.stock}
                hint={
                  stockDelta !== null && stockDelta !== 0 ? (
                    <span className={stockDelta > 0 ? 'font-semibold text-success' : 'font-semibold text-warning'}>
                      Stok berubah {stockDelta > 0 ? '+' : ''}
                      {stockDelta} dari {product?.quantity} {product?.unit}; tercatat sebagai penyesuaian.
                    </span>
                  ) : (
                    'Jumlah stok fisik saat ini.'
                  )
                }
                required
              >
                <input
                  id="product-stock"
                  className="field-input"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={values.stock}
                  onChange={(event) => setField('stock', event.target.value)}
                  aria-invalid={Boolean(errors.stock)}
                  disabled={submitting}
                />
              </Field>
            </FormGrid>
            <FormGrid>
              <Field label="Stok minimum" htmlFor="product-min" error={errors.minStock} hint="Batas peringatan “Hampir Habis”." required>
                <input
                  id="product-min"
                  className="field-input"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={values.minStock}
                  onChange={(event) => setField('minStock', event.target.value)}
                  aria-invalid={Boolean(errors.minStock)}
                  disabled={submitting}
                />
              </Field>
              <Field label="Stok maksimum" htmlFor="product-max" error={errors.maxStock} hint="Batas peringatan “Menumpuk”." required>
                <input
                  id="product-max"
                  className="field-input"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={values.maxStock}
                  onChange={(event) => setField('maxStock', event.target.value)}
                  aria-invalid={Boolean(errors.maxStock)}
                  disabled={submitting}
                />
              </Field>
            </FormGrid>
            <FormGrid>
              <Field
                label="Tanggal kedaluwarsa"
                htmlFor="product-expiry"
                error={errors.expiryDate}
                hint={`Peringatan muncul bila sisa masa simpan ≤ ${expiryWarningDays} hari.`}
                required
              >
                <input
                  id="product-expiry"
                  className="field-input"
                  type="date"
                  value={values.expiryDate}
                  onChange={(event) => setField('expiryDate', event.target.value)}
                  aria-invalid={Boolean(errors.expiryDate)}
                  disabled={submitting}
                />
              </Field>
              <Field label="Lokasi penyimpanan" htmlFor="product-location" error={errors.location} hint="Opsional. Contoh: Gudang Utama - Rak A1">
                <input
                  id="product-location"
                  className="field-input"
                  value={values.location}
                  onChange={(event) => setField('location', event.target.value)}
                  placeholder="Gudang Utama - Rak A1"
                  maxLength={100}
                  aria-invalid={Boolean(errors.location)}
                  disabled={submitting}
                />
              </Field>
            </FormGrid>
          </div>
        </FormSection>
      </form>
    </Drawer>
  );
}
