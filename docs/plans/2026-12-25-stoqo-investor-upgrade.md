# Stoqo — Peningkatan Tampilan & Fitur Siap Investor

Tanggal: 2026-12-25
Status: Rencana implementasi (dikerjakan bertahap, tanpa membangun ulang aplikasi)

## Tujuan

Meningkatkan Stoqo (konsep sistem persediaan internal Carrefour) agar terasa seperti produk SaaS
profesional: dashboard lengkap, prediksi 7/14/30 hari, manajemen pemasok, stok multi-gerai, dan
dashboard dampak bisnis — dengan data yang dihitung dari database (bukan angka acak) serta label
jelas untuk data simulasi/asumsi/target.

Prinsip:
- Tidak membangun ulang. Struktur App Router, layanan, DTO, dan komponen UI yang ada dipertahankan.
- Palet tetap: ungu (primary), putih (surface), biru (accent), hijau/amber/merah hanya untuk status.
- Semua tombol/tab/filter baru harus berfungsi. Tidak ada tombol mati.
- Izin baru bersifat aditif; celah izin lama tetap (WAREHOUSE tanpa `forecast.view`, `orders.view`,
  `reports.view`; PURCHASING tanpa `reports.view`; MANAGER tanpa `orders.create`/`orders.receive`).

## Ringkasan Keputusan

| Area | Keputusan |
| --- | --- |
| Radius pill | Tambah `pill: '999px'` di `tailwind.config.ts` (kelas `rounded-pill` sudah dipakai ±40×). |
| Izin baru | `suppliers.view` (ADMIN, MANAGER, PURCHASING), `stores.view` (ADMIN, MANAGER, WAREHOUSE), `impact.view` (ADMIN, MANAGER, PURCHASING). |
| Prediksi | Tambah `predicted14` pada `ForecastResultDTO` & `predicted14Total` pada ringkasan. |
| Skema | Model `Store` + `StoreStock` (`@@unique([storeId, productId])`), relasi `Product.storeStocks`. |
| Seed | 5 gerai simulasi dengan alokasi deterministik yang berjumlah sama dengan total stok; tambah 16 kejadian stok habis 31–58 hari lalu agar perbandingan 30 hari bermakna. |
| Gerai | Stok Gudang Utama disesuaikan otomatis dengan selisih `Inventory.quantity − Σ StoreStock` agar total selalu sama dengan Data Barang. |
| Dampak bisnis | Kejadian stok habis dihitung dari `StockoutEvent`; waktu & biaya memakai asumsi eksplisit; setiap kartu punya label sumber data. |
| Navigasi | Tambah menu Pemasok, Stok per Gerai, Dampak Bisnis sesuai izin; middleware menambah `/pemasok`, `/gerai`, `/dampak`. |

## Struktur File

Baru:
- `docs/plans/2026-12-25-stoqo-investor-upgrade.md` (dokumen ini)
- `src/lib/services/suppliers.ts` — ringkasan pemasok, produk, status pesanan, riwayat pengiriman
- `src/lib/services/stores.ts` — daftar gerai, stok per gerai, perbandingan antar gerai
- `src/lib/services/impact.ts` — metrik dampak bisnis + metodologi
- `src/app/(app)/pemasok/page.tsx`, `suppliers-view.tsx`
- `src/app/(app)/gerai/page.tsx`, `stores-view.tsx`
- `src/app/(app)/dampak/page.tsx`, `impact-view.tsx`

Diubah:
- `tailwind.config.ts` (radius pill)
- `prisma/schema.prisma`, `prisma/seed.ts`
- `src/lib/roles.ts`, `src/app/(app)/pengaturan/settings-view.tsx`
- `src/types/stoqo.ts`
- `src/lib/services/forecast.ts`, `src/app/(app)/prediksi/forecast-view.tsx`
- `src/lib/services/dashboard.ts`, `src/app/(app)/dashboard/dashboard-view.tsx`
- `src/components/layout/app-shell.tsx`, `src/middleware.ts`
- `package.json`, `.env.example`, `README.md` (pembersihan merek lama)

## Tahapan & Tugas

### Tugas 1 — Token radius & izin
1. `tailwind.config.ts`: `borderRadius.pill = '999px'`.
2. `src/lib/roles.ts`: tambah 3 izin ke union `Permission`, `PERMISSIONS`, `PERMISSION_LABEL`.
3. `settings-view.tsx`: tambah 3 baris `PERMISSION_ROWS`.
4. Verifikasi: `npm run typecheck`.

### Tugas 2 — Skema & seed
1. `schema.prisma`: `Store`, `StoreStock`, relasi di `Product`.
2. `seed.ts`:
   - `STORES` (5 gerai: Central Park [utama], Taman Mini, BSD City, Paris Van Java, Pakuwon Mall) + bobot
     `[0.30, 0.18, 0.26, 0.14, 0.12]`.
   - Alokasi metode sisa terbesar: jumlah per produk = `stock` produk; `minStock` gerai =
     `max(1, round(minStock × bobot))`.
   - Hapus `storeStock` & `store` lebih dulu di blok pembersihan.
   - Tambah kejadian stok habis 31–58 hari lalu (16 kejadian) di `stockoutSeed`.
3. Jalankan `npm run db:reset` setelah `prisma db push` (via db:reset) dan cek ringkasan seed.

### Tugas 3 — Prediksi 7/14/30 hari
1. `forecast.ts`: hitung `need14Raw` di loop 30 hari, `predicted14`, ringkasan `predicted14Total`;
   `getRecommendations(payload?)` menerima payload siap pakai agar dashboard tidak menghitung ulang.
2. `forecast-view.tsx`:
   - `Horizon = '7' | '14' | '30'`; helper `needFor(item, horizon)`.
   - Kartu detail: Stok saat ini, Rata-rata penjualan, Kebutuhan 7/14/30 hari, Perkiraan stok habis.
   - Toggle 3 horizon; kotak proyeksi & tombol saran mengikuti horizon; blok "Alasan pemesanan" ringkas
     (stok, perkiraan habis, kebutuhan + stok pengaman, lead time).
3. Verifikasi: `npm run typecheck`; cek angka 7 ≤ 14 ≤ 30.

### Tugas 4 — Dashboard
1. `dashboard.ts`:
   - `kpis.almostOutCount` (status HAMPIR_HABIS).
   - `forecast` (hanya bila `can(role,'forecast.view')`): ringkasan total 7/14/30, jumlah perlu pesan,
     jumlah kritis, dan 4 barang prioritas (`topNeeds`).
   - Pakai satu `getForecastPayload()` bersama `getRecommendations(payload)`.
2. `dashboard-view.tsx`:
   - KPI utama: Total Stok, Hampir Habis, Mendekati Kedaluwarsa (`KEDALUWARSA_SEMUA`), Stok Aman.
   - Baris sekunder: Nilai Persediaan, Penjualan 7 hari, Pendapatan 7 hari, Pesanan menunggu persetujuan.
   - Kartu "Prediksi Kebutuhan Barang" (7/14/30 hari + daftar barang prioritas, tautan ke `/prediksi?produk=`).
   - Kartu "Ringkasan Kondisi Persediaan": bar komposisi + daftar status (Aman, Hampir habis, Habis,
     Menumpuk, Kedaluwarsa) yang dapat diklik ke filter `/barang?status=...`.
   - Pertahankan tautan yang sudah ada (transaksi, kategori, rekomendasi, notifikasi, fokus peran).
3. Verifikasi: `npm run typecheck`, build, uji Playwright.

### Tugas 5 — Halaman Pemasok (`/pemasok`)
1. `suppliers.ts`: `getSuppliersPageData()` → daftar pemasok berisi kontak, kota, lead time, produk
   (stok, status, nilai), hitungan status pesanan, pesanan aktif, riwayat pengiriman (pesanan terbaru
   dengan tanggal & status), rata-rata hari pengiriman dari pesanan RECEIVED (bila ada), ringkasan.
2. `page.tsx`: guard `suppliers.view`.
3. `suppliers-view.tsx`: pencarian + filter kota + status pesanan; tabel/kartu pemasok; drawer detail
   (Radix Dialog) berisi produk (tautan `/barang?produk=`), status pesanan, riwayat pengiriman
   (tautan `/pemesanan?tab=pesanan&order=`), tautan "Lihat produk di Data Barang".

### Tugas 6 — Stok per Gerai (`/gerai`)
1. `stores.ts`: `getStoresPageData()` → gerai (kode, nama, kota, tipe, utama), ringkasan per gerai,
   stok per produk per gerai dengan penyesuaian otomatis ke gerai utama, perbandingan matriks produk × gerai.
2. `page.tsx`: guard `stores.view`.
3. `stores-view.tsx`: pemilih gerai (kartu tombol), pencarian & filter status, tabel stok gerai terpilih,
   tabel perbandingan antar gerai; label simulasi.

### Tugas 7 — Dampak Bisnis (`/dampak`)
1. `impact.ts`: `getImpactData()`:
   - Kejadian stok habis 30 hari terakhir vs 30 hari sebelumnya (dari `StockoutEvent`) + perubahan %.
   - Nilai barang berisiko (kedaluwarsa + mendekati) dari inventaris; target penurunan 30%.
   - Efisiensi waktu: jumlah transaksi 30 hari × asumsi hemat 2 menit + hemat rekap 4,5 jam/minggu.
   - Potensi penghematan biaya: limbah (target) + tenaga kerja (jam hemat × upah/jam) + penjualan
     yang tidak hilang (kejadian stok habis yang dicegah × asumsi nilai per kejadian).
   - Daftar asumsi & metodologi untuk ditampilkan.
2. `page.tsx`: guard `impact.view`.
3. `impact-view.tsx`: 4 kartu metrik dengan badge sumber data (Data contoh / Simulasi / Target),
   rincian perhitungan, kartu "Metodologi & Asumsi", label keterangan yang jelas.

### Tugas 8 — Navigasi, middleware, branding
1. `app-shell.tsx`: ikon `Truck`, `Store`, `Target`; urutkan menu; label "Stok per Gerai", "Dampak Bisnis".
2. `middleware.ts`: tambah matcher halaman baru.
3. `package.json` (name `stoqo-smart-stock`, description), `.env.example`, `README.md` disesuaikan
   dengan Stoqo; `DATABASE_URL` tidak diubah agar data lama tetap terbaca.

### Tugas 9 — Verifikasi
1. `npm run typecheck` & `npm run build` (hentikan hanya proses di port 3100 sebelum build).
2. `npm run db:reset`, restart server 3100.
3. Playwright:
   - Perbarui `test_dashboard_links.py` untuk tata letak KPI baru; pastikan semua tautan tetap 200.
   - Baru: `test_investor_upgrade.py` — izin & menu per peran, prediksi 7/14/30 (dibandingkan dengan
     `/api/forecast`), dashboard (KPI, widget prediksi, ringkasan kondisi), pemasok (cari, filter,
     drawer, tautan), gerai (pilih gerai, total = total stok, pencarian, perbandingan), dampak
     (metrik, label simulasi/target, ditolak untuk WAREHOUSE), responsif 1440/1024/768/390, tanpa
     error konsol/overflow.
   - Jalankan ulang `test_notif_links.py`, `test_responsive_barang.py`, dan uji alur lama yang relevan.
4. `npm run preview:online` lalu verifikasi gerbang login + halaman baru dari URL publik.

## Kriteria Selesai

- Semua KPI, grafik, prediksi, aktivitas, dan ringkasan kondisi tampil di dashboard dan dapat diklik.
- Prediksi 7/14/30 hari konsisten dengan data penjualan & stok (diuji terhadap API).
- Halaman Pemasok, Stok per Gerai, dan Dampak Bisnis berfungsi penuh, sesuai peran, dan berlabel jelas.
- Tidak ada error tipe, build gagal, error konsol, atau overflow pada lebar 1440/1024/768/390.
- Tautan publik baru diverifikasi.
