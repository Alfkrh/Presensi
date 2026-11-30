# G-Apps Bapperida — Administrasi Presensi & Pengaturan Presensi PKL/Magang

Aplikasi web untuk modul **Administrasi Presensi & Pengaturan Presensi PKL/Magang** pada sistem
G-Apps Bapperida Kabupaten Bogor. Terdiri dari:

1. **Dashboard Admin** (`/pkl-magang/presensi-dashboard`) — desktop-first dengan sidebar.
2. **Portal Presensi Peserta** (`/portal`) — PWA mobile-first dengan bottom navigation.

Seluruh teks antarmuka berbahasa Indonesia. Semua kalkulasi waktu (tanggal, jam, keterlambatan,
batas presensi pulang, jam server) dihitung **di server** memakai **WIB (Asia/Jakarta, UTC+07:00)**.

---

## 1. Menjalankan aplikasi

### Kebutuhan
- Node.js 20+ (diuji pada Node 24)
- PostgreSQL 14+ untuk produksi (opsional untuk pengembangan)

### Langkah

```bash
npm install

# (opsional) salin variabel lingkungan
cp .env.example .env.local

npm run dev
```

Buka **http://127.0.0.1:3000**.

> **Tanpa `DATABASE_URL`**, aplikasi memakai **PGlite** (PostgreSQL di dalam proses, WebAssembly)
> yang menyimpan data di `.data/pglite`. Skema, migrasi, dan seed **sama persis** dengan mode
> PostgreSQL karena memakai dialek SQL PostgreSQL asli. Mode ini hanya untuk pengembangan/demo.

Untuk PostgreSQL:

```bash
# .env.local
DATABASE_URL=postgres://user:password@localhost:5432/gapps_bapperida
JWT_SECRET=ganti-dengan-secret-acak-minimal-32-karakter
FILE_TOKEN_SECRET=ganti-dengan-secret-berkas
```

Migrasi `db/migrations/*.sql` dan seed dijalankan otomatis saat request API pertama (idempotent,
dicatat di tabel `_pkl_migrations`). Seed hanya dijalankan bila tabel `app_users` masih kosong.

Reset data demo:

```bash
rm -rf .data/pglite .data/uploads   # hentikan dev server lebih dahulu
npm run dev
```

Build produksi:

```bash
npm run build
npm start
```

### Akun demo

| Peran | Username | Kata sandi |
| --- | --- | --- |
| Superadmin G-Apps (`gapps_admin`) | `superadmin` | `Gapps#2026` |
| Admin PKL (`pkl.admin`) | `admin.pkl` | `Admin#2026` |
| Pembimbing Lapangan | `pembimbing` | `Bimbing#2026` |
| Operator Kepegawaian | `operator` | `Operator#2026` |
| Peserta (Aditya Pratama) | `peserta` | `Peserta#2026` |
| Peserta (Nadia Putri) | `nadia` | `Peserta#2026` |

Pembimbing hanya melihat peserta binaannya (5 peserta di seed). Operator tidak dapat
menyetujui/menolak jurnal dan tidak dapat mengubah pengaturan (hanya baca).

---

## 2. Stack & struktur

- **Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4**
- **Leaflet** dengan tile satelit Esri (tanpa API key) dan lapisan OSM
- **SheetJS (`xlsx`)** untuk ekspor Excel, CSV native, dan **cetak A4 landscape** via CSS `@page`
- **PostgreSQL** (UUID primary key) / **PGlite** untuk pengembangan
- **JWT** (`jose`, cookie HttpOnly) + **RBAC** di setiap endpoint
- **PWA**: `public/manifest.webmanifest`, `public/sw.js`, ikon PNG yang dibuat oleh
  `scripts/make-icons.mjs`, prompt “Install Aplikasi” di portal

```
app/
  api/…                     REST API (route handlers)
  pkl-magang/               dashboard admin (layout sidebar)
  portal/                   portal peserta (layout bottom navigation)
  masuk/                    login JWT
components/                 UI, peta Leaflet, modal presensi/kamera/izin
db/migrations/001_init.sql  skema PostgreSQL
db/seed.ts                  seed data demo
lib/                        auth, db, WIB, geofence, query rekap, ekspor, berkas
.data/                      (gitignored) PGlite + uploads terproteksi
```

### Hak akses (RBAC)

| Kemampuan | Superadmin | Admin PKL | Pembimbing | Operator |
| --- | :-: | :-: | :-: | :-: |
| Dashboard & Data Presensi | penuh | penuh | binaan (lihat) | penuh |
| Verifikasi / Batalkan presensi | ✔ | ✔ | – | verifikasi |
| Presensi Manual | ✔ | ✔ | – | ✔ |
| Pengajuan Izin | ✔ | ✔ | approve binaan | ✔ |
| Jurnal Harian | ✔ | ✔ | review binaan | lihat |
| Kelola Keterlambatan | ✔ | ✔ | lihat | proses |
| Laporan & ekspor | ✔ | ✔ | binaan | ✔ |
| Pengaturan Presensi | penuh | penuh | baca | baca |

Permissions didefinisikan di `lib/permissions.ts` dan diperiksa di server oleh
`requirePermission(...)`; frontend menyembunyikan menu/tombol yang tidak diizinkan.

---

## 3. Skema database

Sesuai spesifikasi: `pkl_presensi`, `pkl_presensi_keterlambatan`, `pkl_presensi_izin`,
`pkl_presensi_lokasi`, `pkl_presensi_jadwal`, `pkl_presensi_approval`,
`pkl_presensi_audit_log` (append-only), ditambah tabel pendukung:

| Tabel | Keterangan |
| --- | --- |
| `pkl_peserta`, `pkl_bidang` | Data peserta & unit kerja (referensi modul lain) |
| `app_users` | Akun JWT (admin, pembimbing, operator, peserta) |
| `pkl_presensi_jurnal` | Kegiatan jurnal harian (fitur A5/B3 memerlukan tabel ini) |
| `sistem_hari_libur` | **Referensi read-only** hari libur nasional/cuti bersama dari modul Sistem & Hak Akses |
| `_pkl_migrations` | Catatan migrasi yang sudah diterapkan |

Tambahan kolom pada `pkl_presensi` yang tidak ada di daftar spesifikasi tetapi dibutuhkan UI:
`check_in_akurasi`, `check_out_akurasi` (akurasi GPS), serta `created_at`/`updated_at`.
Constraint unik `(peserta_id, tanggal)` mencegah presensi ganda dalam satu hari.

Indeks: `pkl_presensi(tanggal)`, `pkl_presensi(peserta_id)`, `pkl_presensi_izin(peserta_id, tanggal)`,
`pkl_presensi_izin(status)`, `pkl_presensi_jurnal(tanggal)`, `pkl_presensi_audit_log(created_at)`.

Seed default:
- Jadwal: Senin–Kamis **WFO 07:30–16:00**, Jumat **WFH 07:30–16:30**, Sabtu/Minggu **NONAKTIF**.
- Approval 11 jenis izin (`DARURAT` dan `IZIN_KELUAR` = `OTOMATIS`, sisanya `PERLU_PERSETUJUAN`).
- Lokasi kantor BAPPERIDA Cibinong (`-6.4861, 106.8534`, radius **200 m**).
- 12 peserta (11 aktif), ±40 hari presensi/jurnal/izin, hari libur 2026.
- Foto presensi seed berupa berkas SVG contoh di `.data/uploads/presensi/`.

---

## 4. API utama

Semua endpoint admin memakai `authenticateJwt` (cookie `pkl_token` atau `Authorization: Bearer`)
dan `requirePermission`. Endpoint portal memakai `requireRole(["peserta"])`.

| Method & path | Permission |
| --- | --- |
| `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout` | publik / sesi |
| `GET /api/dashboard/summary` | `pkl.presensi.view` |
| `GET /api/presensi/data` | `pkl.presensi.view` |
| `GET /api/presensi/[pesertaId]?tanggal=` | `pkl.presensi.view` |
| `POST /api/presensi/aksi/verifikasi` | `pkl.presensi.verify` |
| `POST /api/presensi/aksi/batal` | `pkl.presensi.batal` |
| `GET/POST /api/presensi/manual` | `pkl.presensi.manual` |
| `GET /api/peserta?q=` | `pkl.presensi.view` |
| `GET /api/izin`, `PATCH /api/izin/[id]` | `izin.view` / `izin.approve` |
| `GET /api/jurnal`, `GET /api/jurnal/[pesertaId]` | `jurnal.view` |
| `GET /api/laporan?tab=rekap\|detail` | `laporan.view` |
| `GET /api/keterlambatan`, `PATCH /api/keterlambatan/[id]` | `keterlambatan.view` / `.proses` |
| `GET/PUT /api/settings/jadwal` | `settings_view` / `settings_manage` |
| `GET/PUT /api/settings/lokasi`, `POST /api/settings/lokasi/uji` | `settings_view` / `settings_manage` |
| `GET/PUT /api/settings/approval` | `settings_view` / `settings_manage` |
| `GET /api/files/[...path]?t=` | token berkas / sesi |
| Portal: `GET /api/portal/status`, `POST /api/portal/presensi`, `GET/POST /api/portal/jurnal`, `POST /api/portal/izin`, `GET /api/portal/riwayat`, `GET /api/portal/profil` | role `peserta` |

Berkas foto/surat disimpan di `.data/uploads` (di luar `public/`) dan hanya dapat diakses melalui
`/api/files/...` dengan token HMAC berumur 8 jam (`uploadFileUrl`) atau cookie sesi.

---

## 5. Aturan & keputusan implementasi

1. **Lampiran izin — aturan final:** **wajib untuk `SAKIT`**, opsional untuk 10 jenis lainnya.
   Validasi dijalankan di server dan di form portal.
2. **Keterlambatan:** dihitung dari `CHECK_IN > jam_masuk acuan` (default 07:30 WIB). Kolom
   `toleransi_menit` tersedia di skema tetapi default **0** agar istilah “acuan 07:30” konsisten.
   Memproses keterlambatan tidak mengubah jam check-in dan tidak membuat presensi baru.
3. **Batalkan presensi:** record presensi dihapus sehingga status kehadiran menjadi tidak hadir
   (Alpha), snapshot lengkap disimpan di `pkl_presensi_audit_log.data_lama`. Alasan wajib.
4. **Verifikasi presensi:** `VERIFIED`/`INVALID` wajib catatan (minimal 5 karakter), tercatat di
   audit log beserta verifikator. Presensi `INVALID` tetap muncul di laporan (kode `A`).
5. **Presensi pulang manual:** hanya untuk tanggal yang punya check-in dan belum check-out; data
   ditandai `source = MANUAL` tanpa foto/GPS. Jam check-in asli tidak diubah.
6. **Geofence:** validasi di server untuk Masuk, Izin Keluar, Kembali, dan Pulang. Mode **WFO**
   menolak titik di luar radius (pesan menyebut jarak & radius); mode **WFH** mengizinkan dari
   luar kantor dan menyimpan flag radius sebenarnya. Presensi manual tidak memakai GPS.
7. **Jurnal:** hanya dapat diisi pada tanggal yang memiliki Presensi Masuk; hari libur/cuti
   bersama/nonaktif tidak dihitung “Belum Diisi”. Halaman admin jurnal tidak mengubah presensi.
8. **Izin OTOMATIS:** pengajuan langsung `DISETUJUI` dengan `diubah_by_name = "SISTEM (Otomatis)"`,
   `metode_saat_diajukan = OTOMATIS`, dan tetap tampil di daftar Pengajuan Izin.
9. **Durasi izin:** inklusif hari kalender (`tanggal` s.d. `tanggal_selesai`).
10. **Kode matriks laporan:** `H` hadir, `T` terlambat, `S` sakit, `I` izin/tidak masuk,
    `D` keperluan kampus/sekolah (padanan dinas luar), `A` alpha/presensi tidak valid, `L` libur.
    Persentase = hadir ÷ hari kerja × 100 (dibatasi periode PKL peserta).

---

## 6. Perbedaan dengan PRD / screenshot yang perlu dikonfirmasi

> **Screenshot acuan tidak terlampir di repositori.** Tidak ada berkas gambar (`.png/.jpg`) pada
> workspace saat implementasi, sehingga tata letak dibangun dari deskripsi rinci pada brief dan
> PRD. Mohon unggah screenshot untuk penyelarasan visual final. Bagian berikut adalah perbedaan
> atau keputusan yang perlu dikonfirmasi:

| No | Hal | PRD / Brief | Implementasi | Perlu konfirmasi |
| --- | --- | --- | --- | --- |
| 1 | Screenshot UI | Disebut sebagai acuan utama | Tidak tersedia di repo; UI mengikuti rincian brief (header, kartu, tabel, badge, sidebar, bottom nav) | Unggah screenshot untuk penyelarasan warna/jarak/label |
| 2 | Jumlah jenis izin | PRD menyebut 4 jenis (+`DINAS_LUAR`); brief meminta 11 jenis | Mengikuti brief: 11 jenis, **tanpa** `DINAS_LUAR` | Apakah `DINAS_LUAR` tetap diperlukan sebagai jenis ke-12? |
| 3 | Kode `D` laporan | PRD: `D` = Dinas Luar | Dipetakan ke `KAMPUS_SEKOLAH` karena jenis dinas luar tidak ada di 11 jenis | Konfirmasi pemetaan ini |
| 4 | Toleransi keterlambatan | PRD punya `toleransi_menit`; brief: terlambat setelah jam masuk acuan | `toleransi_menit` ada di skema, default **0**; UI menampilkan “Acuan 07:30 WIB” | Apakah toleransi 15 menit perlu diaktifkan? |
| 5 | Presensi di luar radius (WFO) | PRD: tetap tercatat dengan flag “luar radius” | Brief meminta validasi server; **ditolak** untuk WFO di luar radius | Apakah perlu mode “catat dengan flag” sebagai opsi? |
| 6 | Pembatalan presensi | Status menjadi tidak hadir | Record presensi dihapus + snapshot audit | Apakah data harus tetap ada dengan flag batal? |
| 7 | Field sumber | Hanya satu kolom `source` | Check-in APP lalu pulang manual → `source = MANUAL`; jam masuk asli dipertahankan | Perlu kolom sumber terpisah untuk masuk/pulang? |
| 8 | Jurnal | Tabel jurnal tidak ada di daftar skema brief | Ditambahkan `pkl_presensi_jurnal` | Konfirmasi nama/relasi tabel |
| 9 | Kolom akurasi GPS | Tidak ada di daftar skema, tetapi UI menampilkan akurasi | Ditambahkan `check_in_akurasi`, `check_out_akurasi` | Konfirmasi penambahan kolom |
| 10 | “Presensi Manual” | Menu Presensi disebut di A3 | Modal tersedia dari header Dashboard, Data Presensi, dan Pengaturan; belum ada halaman menu tersendiri | Apakah perlu item menu sidebar “Presensi Manual”? |
| 11 | Hari libur | Referensi modul Sistem & Hak Akses | Tabel referensi read-only `sistem_hari_libur` + seed 2026 | Sinkronisasi ke modul asli |
| 12 | PWA | Prompt install di portal | `beforeinstallprompt` + panduan manual; ikon PNG dibuat lokal | Uji instalasi di perangkat nyata |
| 13 | Statistik Alpha | Nilai “Alpha” tidak dirinci | Alpha harian dihitung setelah jam pulang untuk peserta aktif tanpa presensi/izin | Konfirmasi definisi alpha harian |

---

## 7. Verifikasi yang dilakukan

- `npx tsc --noEmit` → lolos.
- `npm run build` (Next.js 16, Turbopack) → lolos; semua route admin/portal ter-prerender,
  seluruh API bertanda dynamic.
- Uji API langsung (login JWT + RBAC): ringkasan dashboard, data presensi (tanggal & rentang),
  izin, jurnal, keterlambatan, laporan rekap/detail, jadwal, lokasi, approval, portal status,
  portal jurnal, portal riwayat, portal profil → mengembalikan data sesuai seed.
- **Belum diuji:** klik-through seluruh UI di browser, unggah foto kamera nyata, instalasi PWA
  pada perangkat, cetak PDF di printer fisik, dan perbandingan visual dengan screenshot (berkas
  acuan tidak tersedia). Gunakan akun demo di atas untuk memverifikasi alur tersebut.

## 8. Catatan keamanan produksi

- Ganti `JWT_SECRET` dan `FILE_TOKEN_SECRET`, hapus/ubah akun demo, dan gunakan PostgreSQL
  (`DATABASE_URL`) — PGlite hanya untuk pengembangan.
- Berkas unggahan berada di `.data/uploads` (gitignored). Pada deployment multi-instance, ganti
  penyimpanan berkas dengan object storage dan tetap sajikan lewat endpoint bertoken.
- Jam perangkat klien tidak pernah dipakai untuk keputusan presensi; hanya jam server (WIB).
