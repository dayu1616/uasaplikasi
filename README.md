# Stoqo — Smart Stock Management untuk Carrefour

**Stoqo** adalah konsep aplikasi manajemen persediaan internal untuk gerai Carrefour (*"Kelola Stok, Lebih Mudah!"*): memantau stok, memprediksi kebutuhan barang 7/14/30 hari, mengelola pemesanan ke pemasok, memantau stok multi-gerai, dan merangkum dampak bisnis untuk investor.

> **Catatan:** ini adalah **prototipe internal (konsep)**, bukan aplikasi resmi Carrefour. Seluruh data (produk, penjualan, pesanan, pemasok, gerai, kejadian stok habis) adalah **data contoh/simulasi** yang dihasilkan seed. Prediksi memakai mesin statistik (regresi tren + pola mingguan + penyangga keselamatan), bukan model AI generatif.

Dibangun dengan **Next.js 15 (App Router) + TypeScript + Tailwind CSS 3 + Recharts + Prisma + PostgreSQL**, dengan antarmuka berbahasa Indonesia yang responsif untuk laptop, tablet, dan ponsel.

---

## Akun demo

| Peran | Nama | Email | Password |
| --- | --- | --- | --- |
| Admin Sistem | Rina Kartika | `admin@stoqo.id` | `admin123` |
| Manajer Toko | Budi Santoso | `manajer@stoqo.id` | `manajer123` |
| Admin Gudang | Agus Pratama | `gudang@stoqo.id` | `gudang123` |
| Tim Pengadaan | Sari Wulandari | `pengadaan@stoqo.id` | `pengadaan123` |

## Halaman

| Halaman | Ringkasan | Peran |
| --- | --- | --- |
| **Dashboard** | KPI utama (Total Stok, Hampir Habis, Mendekati Kedaluwarsa, Stok Aman), statistik sekunder (Nilai Persediaan, Penjualan 7 hari, Pendapatan 7 hari, Pesanan menunggu persetujuan), grafik penjualan 7 hari, **Prediksi Kebutuhan Barang** (7/14/30 hari + prioritas), **Ringkasan Kondisi Persediaan**, aktivitas terbaru — dapat diklik ke daftar detail. | Semua peran |
| **Data Barang** | CRUD barang, penyesuaian stok, riwayat mutasi, pencarian, filter kategori/status, tautan langsung `?produk=` dan `?status=`. | Semua (tambah/ubah & stok: Admin, Admin Gudang; hapus: Admin) |
| **Prediksi Stok** | Prediksi kebutuhan 7/14/30 hari per barang: stok saat ini, rata-rata penjualan, kebutuhan, perkiraan stok habis, saran jumlah pesan, dan alasan pemesanan. Data dari penjualan, stok, tren, pola mingguan, dan waktu kirim supplier. | Admin, Manajer, Tim Pengadaan |
| **Pemesanan** | Daftar pesanan pembelian, rekomendasi barang yang perlu dipesan, alur Menunggu Persetujuan → Disetujui → Diterima / Dibatalkan. | Lihat: Admin, Manajer, Tim Pengadaan; Buat: Admin, Tim Pengadaan; Setujui/Batal: Admin, Manajer; Terima: Admin, Tim Pengadaan |
| **Pemasok** | Ringkasan manajemen pemasok (baca-saja): kontak, waktu kirim, produk yang dipasok, status pesanan, riwayat pengiriman; pencarian, filter kota/status, dan panel detail. | Admin, Manajer, Tim Pengadaan |
| **Stok per Gerai** | Simulasi 5 gerai Carrefour: pilih gerai, lihat ringkasan dan tabel stok per barang, filter status, serta tabel perbandingan stok antar gerai. Total seluruh gerai selalu sama dengan total di Data Barang. | Admin, Manajer, Admin Gudang |
| **Dampak Bisnis** | Ringkasan dampak untuk investor: kejadian kehabisan stok (30 hari terakhir vs sebelumnya, dari data), target pengurangan barang terbuang, efisiensi waktu, dan potensi penghematan biaya — tiap angka berlabel **Data contoh**, **Simulasi**, atau **Target**, dengan metodologi & asumsi terbuka. | Admin, Manajer, Tim Pengadaan |
| **Laporan** | Laporan rentang tanggal (preset 7/30/90 hari atau kustom): ringkasan, grafik, tabel, serta **Export PDF** dan **Export Excel**. | Admin, Manajer |
| **Notifikasi** | Peringatan otomatis stok menipis/habis, menumpuk, mendekati/kedaluwarsa, perubahan pesanan; tandai baca satu/semua. | Semua peran |
| **Pengguna** | Kelola akun & peran pengguna. | Admin |
| **Pengaturan** | Profil, ganti password, nama usaha & ambang peringatan stok, matriks izin per peran, kembali ke data contoh. | Semua (pengaturan sistem: Admin) |

### Peran & izin

- **ADMIN** — Admin Sistem: seluruh izin, termasuk pengguna dan pengaturan sistem.
- **MANAGER** — Manajer Toko: melihat prediksi, laporan, pemasok, gerai, dampak bisnis; menyetujui/membatalkan pesanan. Tidak dapat membuat atau menerima pesanan.
- **WAREHOUSE** — Admin Gudang: Data Barang (tambah/ubah, catat stok & penjualan), Stok per Gerai, Notifikasi. Tidak dapat melihat prediksi, pesanan, laporan, pemasok, atau dampak bisnis.
- **PURCHASING** — Tim Pengadaan: Prediksi Stok, Pemesanan (buat, batalkan, terima), Pemasok, Dampak Bisnis. Tidak dapat melihat laporan.

Izin diperiksa di server pada tiap halaman dan API (`src/lib/roles.ts`), bukan hanya menyembunyikan tombol.

## Stack

- **Framework:** Next.js `15.5.31` (App Router, Route Handlers, middleware), React `19.3.1`, TypeScript `5.9.3`
- **UI:** Tailwind CSS `3.4.19`, Recharts `3.11.3`, lucide-react `0.577.0`, Radix Dialog & DropdownMenu, font lokal Plus Jakarta Sans
- **Database:** PostgreSQL 17 + Prisma `6.19.3` (`embedded-postgres` agar bisa berjalan tanpa instalasi PostgreSQL terpisah)
- **Auth:** `jose` (JWT HS256, cookie `httpOnly`), `bcryptjs`
- **Validasi:** `zod`
- **Export:** `pdf-lib` (PDF) dan `exceljs` (Excel)
- **Prediksi:** mesin statistik TypeScript murni di `src/lib/services/forecast.ts`

### Model data (Prisma)

`User`, `Category`, `Supplier`, `Product`, `Inventory`, `Sale` (penjualan harian), `StockTransaction`, `PurchaseOrder`, `StockoutEvent`, `Store`, `StoreStock`, `Notification`, `AppSetting`.

## Menjalankan secara lokal

**Prasyarat:** Node.js 20+ dan npm. PostgreSQL tertanam (`embedded-postgres`) disertakan sehingga tidak perlu instalasi PostgreSQL/Docker terpisah.

```powershell
# 1) Instal dependensi (postinstall menjalankan prisma generate)
npm install

# 2) Salin konfigurasi lingkungan bila .env belum ada
Copy-Item .env.example .env

# 3) Terminal 1 — jalankan PostgreSQL lokal di latar belakang (port 5432)
npm run db:start

# 4) Terminal 2 — siapkan skema + data contoh
npm run setup        # prisma generate + db push + seed

# 5) Jalankan aplikasi
npm run dev          # http://localhost:3000
```

Atau jalankan mode produksi di port 3100 (port yang dipakai `preview:online`):

```powershell
npm run build
npm run start -- -p 3100
```

Buka `http://localhost:3000` (atau `http://localhost:3100`), lalu masuk dengan salah satu akun demo di atas. Seluruh halaman aplikasi berada di belakang login.

### Preview publik (opsional)

```powershell
npm run preview:online
```

Skrip `scripts/online.ps1` membuat Cloudflare Quick Tunnel ke `http://localhost:3100` dan mencetak URL publik `https://*.trycloudflare.com`. URL berlaku selama laptop menyala dan berubah bila tunnel dijalankan ulang.

### Data contoh (hasil seed)

Seed deterministik relatif terhadap tanggal hari ini: 4 pengguna, 5 kategori, 6 pemasok, 24 produk, 5 gerai simulasi (120 baris stok gerai), 90 hari penjualan harian, 5 pesanan pembelian contoh, 25 kejadian stok habis (9 dalam 30 hari terakhir, 16 pada 30 hari sebelumnya), transaksi stok, pengaturan, dan notifikasi contoh.

Kembalikan ke kondisi demo bersih: `npm run db:reset` (push ulang skema + seed).

### Variabel lingkungan (`.env`)

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | Ya | `postgresql://postgres:postgres@localhost:5432/supplylens?schema=public` (nama database `supplylens` dipertahankan) |
| `AUTH_SECRET` | Ya | Kunci tanda tangan JWT (min. 32 karakter; ganti di produksi) |
| `PG_PORT`, `PG_DATABASE` | Tidak | Port & nama database untuk `scripts/db.ts` (default `5432`, `supplylens`) |
| `PG_DATA_DIR` | Tidak | Lokasi cluster embedded (default `.pgdata` di root proyek) |

### Catatan cluster PostgreSQL tertanam

- Cluster diinisialisasi sebagai **UTF8** (`--encoding=UTF8 --locale=C` di `scripts/db.ts`) agar karakter non-ASCII (`→`, `–`, `•`) dapat disimpan.
- Jika memakai cluster lama yang gagal menyimpan karakter non-ASCII: hentikan DB, hapus folder `.pgdata`, jalankan `npm run db:start`, lalu `npm run setup`.
- `npm run db:status` memeriksa apakah PostgreSQL dapat dihubungi.

## Struktur proyek

```
prisma/
  schema.prisma            Skema database
  seed.ts                  Data contoh deterministik (termasuk gerai & kejadian stok habis)
scripts/
  db.ts                    PostgreSQL tertanam (start/stop/status)
  online.ps1               Cloudflare Quick Tunnel untuk preview publik
src/
  app/
    (app)/                 Halaman ber-sesi: dashboard, barang, prediksi, pemesanan,
                           pemasok, gerai, dampak, laporan, notifikasi, pengguna,
                           pengaturan, akses-ditolak
    login/                 Halaman masuk (akun demo)
    api/                   Route handler REST: auth, products, stock, forecast, orders,
                           reports (+ export), notifications, profile, users, settings
  components/
    layout/                AppShell (sidebar + topbar) & logout
    ui/                    Card, Badge, Button, Field, Modal/Drawer, Toast, dll.
    brand.tsx              Identitas visual Stoqo & ilustrasi Carrefour (bukan logo resmi)
  lib/
    roles.ts               Peran, izin, label (dipakai server & klien)
    services/              dashboard, forecast, purchase-orders, products, suppliers,
                           stores, impact, reports, notifications, alerts, users
    export/                Generator PDF (pdf-lib) & Excel (exceljs)
    auth.ts, session.ts    Sesi JWT httpOnly, getCurrentUser
    page-guard.ts          Pengalihan ke /akses-ditolak bila peran tidak berizin
    validations.ts         Skema zod
  middleware.ts            Proteksi rute (edge) berbasis token sesi
  types/stoqo.ts           Tipe DTO bersama
```

## Skrip npm

| Skrip | Fungsi |
| --- | --- |
| `npm run dev` | Server pengembangan Next.js |
| `npm run build` | Generate Prisma Client + build produksi |
| `npm run start -- -p 3100` | Menjalankan hasil build produksi di port 3100 |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint Next.js |
| `npm run db:start` / `db:stop` / `db:status` | Kelola PostgreSQL tertanam |
| `npm run db:push` / `db:seed` / `db:reset` | Sinkronkan skema / isi ulang data contoh / reset penuh |
| `npm run setup` | Generate Prisma + push skema + seed (instalasi awal) |
| `npm run preview:online` | Buka preview publik via Cloudflare Quick Tunnel (port 3100) |
| `npm run db:studio` | Prisma Studio |

## Catatan teknis

- **Semua halaman aplikasi di belakang login.** Middleware memeriksa sesi; tiap halaman & API tetap memeriksa izin peran di server dan mengalihkan ke `/akses-ditolak` bila tidak berizin.
- **API:** respons sukses `{ data: ... }`; error `{ error, fields? }` dengan status HTTP yang sesuai (401/403/404/409/422).
- **Halaman `(app)`** bertanda `force-dynamic`, sehingga data diambil saat request (bukan saat build).
- **Label sumber angka:** di halaman Dampak Bisnis, **Data contoh** = dihitung dari database contoh; **Simulasi** = estimasi berbasis asumsi; **Target** = target internal. Asumsi ditampilkan terbuka di halaman.
- **Stok per gerai** adalah simulasi. Jumlah stok seluruh gerai selalu disamakan dengan total di Data Barang dengan membebankan selisihnya ke gerai utama.
