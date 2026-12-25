import { z } from 'zod';
import { ALL_ROLES } from '@/lib/roles';

const dayKeySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Gunakan format tanggal YYYY-MM-DD.')
  .refine((value) => !Number.isNaN(new Date(`${value}T00:00:00.000Z`).getTime()), 'Tanggal tidak valid.');

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Maksimal ${max} karakter.`)
    .optional()
    .transform((value) => (value ? value : undefined));

const passwordSchema = z
  .string()
  .min(8, 'Kata sandi minimal 8 karakter.')
  .max(72, 'Kata sandi maksimal 72 karakter.')
  .regex(/[A-Za-z]/, 'Kata sandi harus memuat huruf.')
  .regex(/[0-9]/, 'Kata sandi harus memuat angka.');

/* --------------------------------- Autentikasi ------------------------------ */

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Email atau nama pengguna wajib diisi.').max(120),
  password: z.string().min(1, 'Kata sandi wajib diisi.').max(120),
});

/* ---------------------------------- Produk --------------------------------- */

export const productSchema = z
  .object({
    name: z.string().trim().min(2, 'Nama barang minimal 2 karakter.').max(100, 'Nama barang maksimal 100 karakter.'),
    sku: z
      .string()
      .trim()
      .min(3, 'Kode barang minimal 3 karakter.')
      .max(24, 'Kode barang maksimal 24 karakter.')
      .regex(/^[A-Za-z0-9-]+$/, 'Kode barang hanya boleh berisi huruf, angka, dan tanda hubung.')
      .transform((value) => value.toUpperCase()),
    categoryId: z.string().min(1, 'Pilih kategori barang.'),
    supplierId: z.string().min(1, 'Pilih supplier barang.'),
    unit: z.string().trim().min(1, 'Satuan wajib diisi.').max(12, 'Satuan maksimal 12 karakter.'),
    price: z.coerce.number({ invalid_type_error: 'Harga harus berupa angka.' }).min(0, 'Harga tidak boleh negatif.').max(1_000_000_000),
    stock: z.coerce
      .number({ invalid_type_error: 'Stok harus berupa angka.' })
      .int('Stok harus bilangan bulat.')
      .min(0, 'Stok tidak boleh negatif.')
      .max(1_000_000, 'Stok terlalu besar.'),
    minStock: z.coerce
      .number({ invalid_type_error: 'Stok minimum harus berupa angka.' })
      .int('Stok minimum harus bilangan bulat.')
      .min(0, 'Stok minimum tidak boleh negatif.')
      .max(1_000_000),
    maxStock: z.coerce
      .number({ invalid_type_error: 'Stok maksimum harus berupa angka.' })
      .int('Stok maksimum harus bilangan bulat.')
      .min(1, 'Stok maksimum minimal 1.')
      .max(1_000_000),
    expiryDate: dayKeySchema,
    location: optionalText(100),
    description: optionalText(300),
  })
  .refine((data) => data.maxStock > data.minStock, {
    path: ['maxStock'],
    message: 'Stok maksimum harus lebih besar dari stok minimum.',
  });

export const productUpdateSchema = productSchema;

/* ------------------------------ Pergerakan stok ----------------------------- */

export const stockMovementSchema = z
  .object({
    mode: z.enum(['IN', 'OUT', 'SALE', 'ADJUST']),
    quantity: z.coerce.number().int('Jumlah harus bilangan bulat.').min(1, 'Jumlah minimal 1.').max(1_000_000).optional(),
    newStock: z.coerce.number().int('Stok harus bilangan bulat.').min(0, 'Stok tidak boleh negatif.').max(1_000_000).optional(),
    note: z.string().trim().max(200, 'Catatan maksimal 200 karakter.').optional(),
    reference: z.string().trim().max(60, 'Referensi maksimal 60 karakter.').optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === 'ADJUST') {
      if (data.newStock === undefined) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['newStock'], message: 'Masukkan jumlah stok baru.' });
      }
      if (!data.note || data.note.length < 3) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['note'], message: 'Tuliskan alasan penyesuaian stok.' });
      }
    } else if (data.quantity === undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['quantity'], message: 'Masukkan jumlah barang.' });
    }
  });

/* --------------------------------- Pemesanan -------------------------------- */

export const createOrderSchema = z.object({
  productId: z.string().min(1, 'Produk wajib dipilih.'),
  quantity: z.coerce
    .number({ invalid_type_error: 'Jumlah pesanan harus berupa angka.' })
    .int('Jumlah pesanan harus bilangan bulat.')
    .min(1, 'Jumlah pesanan minimal 1.')
    .max(1_000_000, 'Jumlah pesanan terlalu besar.'),
  notes: optionalText(300),
});

export const orderActionSchema = z.object({
  action: z.enum(['APPROVE', 'CANCEL', 'RECEIVE']),
  reason: optionalText(300),
});

/* ---------------------------------- Pengguna -------------------------------- */

const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Nama pengguna minimal 3 karakter.')
  .max(24, 'Nama pengguna maksimal 24 karakter.')
  .regex(/^[a-z0-9._-]+$/, 'Nama pengguna hanya boleh berisi huruf kecil, angka, titik, garis bawah, atau tanda hubung.');

export const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.').max(80, 'Nama lengkap maksimal 80 karakter.'),
  username: usernameSchema,
  email: z.string().trim().toLowerCase().email('Format email tidak valid.').max(120),
  role: z.enum(ALL_ROLES as [string, ...string[]], { errorMap: () => ({ message: 'Pilih peran pengguna.' }) }),
  password: passwordSchema,
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.').max(80, 'Nama lengkap maksimal 80 karakter.'),
  username: usernameSchema,
  email: z.string().trim().toLowerCase().email('Format email tidak valid.').max(120),
  role: z.enum(ALL_ROLES as [string, ...string[]], { errorMap: () => ({ message: 'Pilih peran pengguna.' }) }),
  password: z
    .string()
    .optional()
    .transform((value) => (value ? value : undefined))
    .refine((value) => value === undefined || passwordSchema.safeParse(value).success, {
      message: 'Kata sandi minimal 8 karakter serta memuat huruf dan angka.',
    }),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.').max(80, 'Nama lengkap maksimal 80 karakter.'),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Nama pengguna minimal 3 karakter.')
    .max(24, 'Nama pengguna maksimal 24 karakter.')
    .regex(/^[a-z0-9._-]+$/, 'Nama pengguna hanya boleh berisi huruf kecil, angka, titik, garis bawah, atau tanda hubung.'),
  email: z.string().trim().toLowerCase().email('Format email tidak valid.').max(120),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Kata sandi saat ini wajib diisi.').max(120),
  newPassword: passwordSchema,
});

/* --------------------------------- Pengaturan ------------------------------- */

export const settingsSchema = z.object({
  expiryWarningDays: z.coerce
    .number({ invalid_type_error: 'Batas peringatan harus berupa angka.' })
    .int('Gunakan bilangan bulat.')
    .min(1, 'Minimal 1 hari.')
    .max(90, 'Maksimal 90 hari.'),
  safetyStockBufferPercent: z.coerce
    .number({ invalid_type_error: 'Buffer harus berupa angka.' })
    .int('Gunakan bilangan bulat.')
    .min(0, 'Minimal 0%.')
    .max(50, 'Maksimal 50%.'),
});
