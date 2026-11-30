# Product Requirement Document (PRD)
## Modul Administrasi Presensi & Pengaturan Presensi PKL/Magang
### G-Apps Bapperida Kabupaten Bogor

---

### 1. Ringkasan Eksekutif (Executive Summary)
Modul **Administrasi Presensi** dan **Pengaturan Presensi** adalah komponen *backoffice* utama pada sistem **G-Apps Bapperida** yang dirancang untuk mengelola, memantau, memvalidasi, serta mengonfigurasi seluruh tata kelola kehadiran siswa SMK dan mahasiswa magang di lingkungan Badan Perencanaan Pembangunan, Riset dan Inovasi Daerah (BAPPERIDA) Kabupaten Bogor.

Modul ini melengkapi portal presensi publik (*mobile-first*) dengan menyediakan kontrol terpusat bagi Administrator Kepegawaian, Pembimbing Lapangan, dan Pimpinan Bidang. Ruang lingkup modul ini mencakup:
1. **Grup Menu Presensi**:
   - **Dashboard**: Ringkasan kehadiran *real-time* hari ini, indikator keterlambatan, metrik ketidakhadiran, status libur nasional/kantor, serta pintasan presensi manual darurat.
   - **Data Presensi**: Pemantauan presensi harian per peserta (WFO/WFH), log riwayat (*Check-in*, *Leave-out*, *Return*, *Check-out*), koordinat GPS, foto bukti kamera, dan aksi verifikasi keabsahan data (*Valid* / *Tidak Valid*).
   - **Pengajuan Izin**: Antrean dan pemrosesan permohonan izin (Sakit, Tidak Masuk, Dinas Luar) lengkap dengan durasi rentang kalender, lampiran dokumen, dan catatan approval.
   - **Jurnal Harian**: Pemantauan, review, dan verifikasi keterisian logbook aktivitas harian yang wajib diisi oleh peserta magang.
   - **Laporan Presensi**: Analitik kehadiran komprehensif, visualisasi matriks kehadiran bulanan, filter lintas bidang & instansi, serta ekspor dokumen resmi (.xlsx, .csv, dan format cetak).
   - **Kelola Keterlambatan**: Pemrosesan khusus bagi peserta yang *check-in* melewati jam masuk acuan tanpa merusak integritas jam kehadiran asli (*single source of truth*).
2. **Grup Menu Pengaturan Presensi**:
   - **Jadwal Presensi**: Penentuan jam masuk kerja, jam kepulangan, batas toleransi menit terlambat, serta penentuan mode kerja harian (*WFO*, *WFH*, atau *Nonaktif*) untuk 7 hari kalender.
   - **Lokasi & Geofence**: Konfigurasi titik koordinat kantor Bapperida (*Latitude* & *Longitude*), radius toleransi jarak dalam meter, dan pengujian geofence langsung berbasis peta interaktif.
   - **Approval**: Konfigurasi fleksibel metode persetujuan per jenis izin (*Perlu Persetujuan Manual* oleh Admin/Pembimbing vs *Otomatis Disetujui* oleh sistem).

---

### 2. Latar Belakang & Masalah (Problem Statement)

| Kendala Operasional Sebelumnya | Solusi Melalui Modul Administrasi & Pengaturan |
| :--- | :--- |
| **Kurangnya Visibilitas Harian Real-time**<br>Admin tidak dapat mengetahui siapa saja peserta magang yang hadir tepat waktu, terlambat, izin ke luar kantor, atau absen pada hari kerja berjalan. | **Dashboard Presensi Real-Time** dengan *live counter*, badge status interaktif, dan notifikasi anomali kehadiran harian. |
| **Keterlambatan Tidak Terkelola Secara Adil**<br>Peserta yang terlambat karena alasan mendesak (misal: penugasan mendadak atau kendala transportasi) sulit didokumentasikan tanpa mengubah jam masuk asli. | **Submenu Kelola Keterlambatan** yang memungkinkan Admin memproses status keterlambatan (Diterima dengan Alasan / Ditolak / Diabaikan) dengan tetap menjaga jam *check-in* asli. |
| **Proses Approval Izin yang Kaku**<br>Seluruh izin harus menunggu respon admin manual, menyebabkan peserta menunggu lama saat izin sakit mendadak atau izin dinas lapangan. | **Konfigurasi Approval Dinamis** yang dapat diatur per jenis izin (*Auto-approval* vs *Manual Approval*). |
| **Validasi Lokasi Fisik Rawan Disalahgunakan**<br>Titik kantor dan radius presensi statis sulit disesuaikan ketika ada perpindahan gedung atau perluasan area kantor. | **Peta Geofence Interaktif** dengan kemampuan pengaturan koordinat desimal, radius meter dinamis, dan pengujian titik secara langsung (*live testing*). |
| **Kebutuhan Rekapitulasi Laporan Siap Cetak**<br>Pembimbing universitas/sekolah memerlukan bukti rekap kehadiran fisik/digital terverifikasi untuk dasar nilai magang. | **Laporan Matriks Kehadiran & Ekspor Excel/PDF** lengkap dengan kode status standar, persentase kehadiran, dan ringkasan pelanggaran. |

---

### 3. Matriks Peran & Hak Akses (RBAC Matrix)

| Modul / Submenu | Superadmin (`gapps_admin`) | Admin PKL (`pkl.admin`) | Pembimbing Lapangan | Operator Kepegawaian |
| :--- | :---: | :---: | :---: | :---: |
| **Dashboard Presensi** | Full Access | Full Access | View Bidang Binaan | View & Audit |
| **Data Presensi & Verifikasi** | Full Access + Revise | Full Access + Revise | View Binaan | Full Access |
| **Presensi Manual (Check-in/Out Darurat)** | Full Access | Full Access | No | Full Access |
| **Pengajuan Izin (Approve/Reject)** | Full Access | Full Access | Approve Binaan | Full Access |
| **Jurnal Harian (Review & Catatan)** | Full Access | Full Access | Full Access Binaan | View Only |
| **Laporan Presensi (Export Excel/PDF)** | Full Access | Full Access | Export Binaan | Full Access |
| **Kelola Keterlambatan (Proses Status)** | Full Access | Full Access | No | Full Access |
| **Pengaturan Jadwal (Jam & Hari Kerja)** | Full Access | Full Access | Read-Only | Read-Only |
| **Pengaturan Lokasi & Geofence** | Full Access | Full Access | Read-Only | Read-Only |
| **Pengaturan Approval (Metode Persetujuan)** | Full Access | Full Access | Read-Only | Read-Only |
| **Audit Log Konfigurasi & Transaksi** | Full Access | Full Access | No | Read-Only |

---

### 4. Diagram Alur Kerja Sistem (System Workflow)

```mermaid
flowchart TD
    subgraph S1["1. Siklus Harian Presensi"]
        A[Peserta Presensi via Portal Publik] --> B{Validasi Server WIB & Geofence}
        B -- "Sesuai Radius" --> C[Tercatat Masuk]
        B -- "Di Luar Radius" --> D[Tercatat Masuk dengan Flag Luar Radius]
        C & D --> E{Cek Jam Masuk Acuan}
        E -- "<= Jam Masuk" --> F[Hadir Tepat Waktu]
        E -- "> Jam Masuk" --> G[Masuk Antrean Kelola Keterlambatan]
    end

    subgraph S2["2. Backoffice Admin / Operator"]
        H[Dashboard Presensi Admin] --> I[Data Presensi: Verifikasi Foto/GPS]
        H --> J[Kelola Keterlambatan: Proses Alasan Peserta]
        H --> K[Pengajuan Izin: Evaluasi Bukti & Durasi]
        H --> L[Jurnal Harian: Verifikasi Logbook Kegiatan]
        H --> M[Laporan Presensi: Matriks Harian & Ekspor Excel/Cetak]
    end

    subgraph S3["3. Pengaturan Sistem Presensi"]
        N[Tab Jadwal] -->|Simpan Jam/Mode WFO-WFH| O[(pkl_presensi_jadwal)]
        P[Tab Lokasi] -->|Simpan Lat/Lng & Radius| Q[(pkl_presensi_lokasi)]
        R[Tab Approval] -->|Pilih Otomatis/Perlu Persetujuan| S[(pkl_presensi_approval)]
        O & Q & S -->|Pemberlakuan Aturan| B
    end

    G -.-> J
    K -.-> S
```

---

### 5. Kebutuhan Fungsional: Modul Presensi (Presensi Group)

#### 5.1. Dashboard Presensi (`/pkl-magang/presensi-dashboard`)
* **Statistik Cepat (Live Counter Cards)**:
  1. *Total Peserta Aktif*: Jumlah total siswa/mahasiswa PKL berstatus aktif pada hari berjalan.
  2. *Presensi Masuk*: Total peserta yang telah check-in hari ini, dirinci menjadi:
     - Hadir Tepat Waktu (sebelum batas jam masuk acuan).
     - Terlambat (melewati jam masuk acuan).
  3. *Sedang Izin Keluar*: Total peserta yang sedang berada di luar kantor (status *LEAVE_OUT* aktif).
  4. *Presensi Pulang*: Total peserta yang telah menyelesaikan tugas hari ini (*CHECK_OUT* selesai).
  5. *Izin / Sakit / Dinas*: Total peserta dengan status izin resmi yang disetujui.
  6. *Belum Presensi*: Peserta aktif yang belum melakukan check-in hingga jam pemantauan.
* **Banner Status Hari Libur**:
  - Deteksi otomatis hari Sabtu/Minggu (Nonaktif) atau Hari Libur Nasional / Cuti Bersama yang terkonfigurasi.
* **Tindakan Darurat: Presensi Manual (Fallback Action)**:
  - Form modal untuk mencatat **Presensi Masuk Manual** dan **Presensi Pulang Manual** bagi peserta yang mengalami kendala teknis (HP rusak, kamera error, atau sinyal mati).
  - Pilihan peserta menggunakan pencarian asynchronous, pemilihan tanggal presensi, waktu manual WIB, serta kolom wajib `Alasan Manual` yang dicatat ke dalam audit trail.
* **Live Feed Aktivitas Terbaru**:
  - Menampilkan riwayat transaksi presensi masuk/pulang/izin terbaru dengan penanda waktu, nama peserta, instansi asal, dan status verifikasi.

---

#### 5.2. Data Presensi (`/pkl-magang/presensi-dashboard/data`)
* **Dua Mode Tampilan**:
  1. *Mode Tanggal Tunggal*: Menampilkan detail seluruh peserta pada satu tanggal kalender terpilih.
  2. *Mode Rentang Tanggal*: Menampilkan rekap kumulatif kehadiran tiap peserta dalam satu periode (misal: 1 bulan atau rentang kustom).
* **Fitur Filter & Pencarian**:
  - Pencarian fleksibel berdasarkan Nama Lengkap atau Nomor ID PKL/Magang.
  - Filter berdasarkan Bidang Penempatan Bapperida (Data dinamis dari unit kerja).
  - Filter Asal Sekolah / Perguruan Tinggi.
  - Filter Status Kehadiran (*Hadir*, *Terlambat*, *Izin*, *Sakit*, *Dinas Luar*, *Alpha / Tidak Hadir*).
  - Filter Status Verifikasi (*Pending*, *Verified*, *Invalid*).
* **Modal Detail Presensi Peserta**:
  - Menampilkan foto kamera asli saat *Check-in* dan *Check-out*.
  - Menampilkan titik koordinat GPS (*latitude, longitude, akurasi, jarak dari kantor*) beserta visualisasi peta mini.
  - Log kronologis peristiwa lengkap (*Check-in*, *Leave-out*, *Return*, *Check-out*, *Audit perubahan manual*).
* **Aksi Verifikasi & Pembatalan**:
  - Tombol **Verifikasi Presensi** untuk menandai data sebagai `VERIFIED` atau `INVALID` (disertai input catatan verifikator).
  - Tombol **Batalkan Presensi** untuk menganulir presensi palsu atau anomali fatal, yang otomatis menurunkan status kehadiran peserta menjadi tidak hadir.

---

#### 5.3. Pengajuan Izin (`/pkl-magang/presensi-dashboard/izin`)
* **Kategori Izin**:
  - `SAKIT`: Wajib menyertakan bukti/surat keterangan dokter (mendukung pratinjau file PDF/gambar).
  - `TIDAK_MASUK`: Izin keperluan pribadi/keluarga mendesak.
  - `DINAS_LUAR`: Penugasan resmi pendampingan kegiatan lapangan oleh Bapperida.
  - `LAINNYA`: Izin khusus dengan persetujuan pembimbing.
* **Logika Perhitungan Tanggal**:
  - Satu pengajuan dapat mencakup rentang tanggal (*tanggal_mulai* s.d. *tanggal_selesai*).
  - Durasi hari kalender dihitung otomatis oleh sistem.
* **Workflow Persetujuan**:
  - Tombol aksi cepat: **Setujui** (`DISETUJUI`) dan **Tolak** (`DITOLAK`).
  - Penolakan izin mewajibkan pengisian `Catatan Penolakan` agar peserta mengetahui alasan revisi/penolakan di portal publik.
  - Setiap perubahan status mencatat identitas verifikator (`diubah_by_user_id` & `diubah_by_name`) dan stempel waktu WIB.

---

#### 5.4. Jurnal Harian / Logbook (`/pkl-magang/presensi-dashboard/jurnal-harian`)
* **Monitoring Keterisian Logbook**:
  - Daftar jurnal kegiatan harian yang dikirimkan oleh peserta magang.
  - Indikator kesesuaian: Tanggal logbook vs Tanggal presensi masuk (peserta hanya dapat mengisi jurnal jika memiliki catatan hadir).
* **Pemeriksaan Isi Kegiatan**:
  - Rentang waktu pengerjaan tugas (`jam_mulai` – `jam_selesai`).
  - Uraian ringkas tugas yang diselesaikan dan output/hasil kerja konkret.
  - Lampiran foto bukti dokumentasi pendukung.
* **Umpan Balik & Evaluasi**:
  - Kolom catatan/feedback dari Pembimbing Lapangan untuk membimbing kualitas laporan peserta.

---

#### 5.5. Laporan Presensi & Rekapitulasi (`/pkl-magang/presensi-dashboard/laporan`)
* **Tampilan Matriks Kehadiran (Monthly Matrix View)**:
  - Tabel kisi-kisi kalender bulanan di mana kolom horizontal adalah tanggal 1 hingga 31, dan baris vertikal adalah nama-nama peserta magang.
  - Pengkodean warna dan simbol standar:
    - `H`: Hadir Tepat Waktu (Hijau).
    - `T`: Terlambat (Kuning/Oranye).
    - `S`: Sakit (Biru Muda).
    - `I`: Izin Tidak Masuk (Ungu).
    - `D`: Dinas Luar (Indigo).
    - `A`: Alpha / Tanpa Keterangan / Presensi Invalid (Merah).
    - `L`: Libur Akhir Pekan / Libur Nasional (Abu-abu Gelap).
* **Ringkasan Indikator Kehadiran**:
  - Kolom kalkulasi otomatis: Total Hari Efektif, Hadir WFO, Hadir WFH, Total Terlambat (menit & frekuensi), Akumulasi Sakit/Izin, Total Alpha, dan **Persentase Tingkat Kehadiran (%)**.
* **Ekspor & Cetak Dokumen**:
  - **Export Excel (.xlsx)**: File spreadsheet terstruktur siap olah dengan styling header dan rumus persentase.
  - **Export CSV (.csv)**: Data mentah untuk integrasi sistem lain.
  - **Cetak / PDF Format Resmi**: Tata letak siap cetak ukuran A4 Lanskap yang dilengkapi identitas Pemerintah Kabupaten Bogor, BAPPERIDA, periode laporan, dan kolom tanda tangan pembimbing/kepala bidang.

---

#### 5.6. Kelola Keterlambatan (`/pkl-magang/presensi-dashboard/keterlambatan`)
* **Prinsip Dasar**:
  - Menu khusus untuk menindaklanjuti peserta yang memiliki jam *CHECK_IN* lebih besar dari jam masuk acuan yang ditentukan di Pengaturan Jadwal (default: 07:30 WIB).
  - **Data Integrity**: Pemrosesan keterlambatan **TIDAK PERNAH** mengubah jam asli *check-in*, tidak membuat record presensi baru, dan tidak menghapus data historis.
* **Status Pemrosesan Keterlambatan**:
  1. `BELUM_DIPROSES` (Antrean default saat keterlambatan terdeteksi).
  2. `DITERIMA_DENGAN_ALASAN` (Dispensasi: keterlambatan dapat dimaklumi karena tugas dinas mendadak, cuaca ekstrem, atau kendala terverifikasi).
  3. `DITOLAK` (Keterlambatan tidak dapat ditoleransi; tercatat sebagai pelanggaran kedisiplinan pada rekap akhir).
  4. `DIABAIKAN` (Kasus keterlambatan anomali yang diselesaikan lewat jalur administratif lain).
* **Form Proses Keterlambatan**:
  - Pilihan contoh alasan cepat (dropdown template alasan umum) atau input alasan khusus.
  - Catatan resmi verifikator yang akan ditampilkan pada riwayat peserta.

---

### 6. Kebutuhan Fungsional: Modul Pengaturan Presensi (Settings Group)
Antarmuka terpusat di rute `/pkl-magang/settings/presensi` yang dilindungi hak akses khusus Admin (`pkl.presensi.settings_manage`). Halaman ini menggunakan navigasi 3 tab:

#### 6.1. Tab 1: Jadwal Presensi (`PengaturanJadwalSection`)
* **Konfigurasi Hari Kerja Kalender (Senin s.d. Minggu)**:
  - Setiap hari kalender dapat diatur mode kerjanya:
    - `WFO` (Work From Office): Peserta wajib presensi di dalam radius geofence kantor.
    - `WFH` (Work From Home): Peserta dapat presensi dari luar radius geofence kantor.
    - `NONAKTIF` (Hari Libur): Sistem menutup jendela presensi; presensi tidak diwajibkan.
  - Nilai bawaan default sistem:
    - *Senin – Kamis*: WFO
    - *Jumat*: WFH
    - *Sabtu & Minggu*: NONAKTIF
* **Parameter Waktu & Jam Kerja**:
  - **Jam Masuk Acuan** (Format `HH:mm`, default `07:30 WIB`): Batas waktu kehadiran tepat waktu.
  - **Toleransi Keterlambatan** (dalam menit, misal `15 menit`): Masa tenggang sebelum sistem menandai peserta sebagai Terlambat.
  - **Jam Pulang Minimal** (Format `HH:mm`, default `16:00 WIB` untuk Senin-Kamis, `16:30 WIB` untuk Jumat): Waktu paling awal tombol presensi pulang dibuka untuk peserta.
* **Pemberitahuan Perubahan Belum Disimpan (Dirty State Guard)**:
  - Sistem mendeteksi perubahan formulir; jika pengguna mencoba beralih tab sebelum menekan tombol simpan, muncul dialog konfirmasi agar data tidak hilang.

---

#### 6.2. Tab 2: Lokasi & Geofence (`PengaturanLokasiSection`)
* **Parameter Geospasial Kantor**:
  - **Latitude**: Derajat lintang kantor pusat Bapperida Bogor (rentang `-90` s.d. `90`).
  - **Longitude**: Derajat bujur kantor pusat Bapperida Bogor (rentang `-180` s.d. `180`).
  - **Radius Geofence**: Jarak toleransi dalam satuan **meter** (contoh default: `100 meter` s.d. `250 meter`).
  - **Nama Lokasi & Alamat**: Keterangan identitas lokasi resmi (contoh: *Gedung Bapperida Kab. Bogor, Komplek Pemda Cibinong*).
* **Peta Geofence Interaktif (Interactive Leaflet/OSM Map)**:
  - Visualisasi pin marker lokasi kantor di tengah peta.
  - Lingkaran radius transparan yang merepresentasikan jangkauan geofence secara visual.
  - Kemampuan menggeser marker (*drag & drop*) atau mengklik titik baru pada peta untuk memperbarui latitude & longitude otomatis.
* **Alat Pengujian Geofence Langsung (Live Geofence Testing)**:
  - Form uji cepat koordinat: Admin dapat memasukkan koordinat acak atau mendeteksi lokasi perangkat saat ini untuk memverifikasi apakah titik tersebut masuk ke dalam radius kantor atau di luar radius (*Dalam Radius / Luar Radius*).

---

#### 6.3. Tab 3: Approval (`PengaturanApprovalSection`)
* **Pengaturan Metode Persetujuan per Jenis Izin**:
  - Mengatur mekanisme approval untuk setiap kategori pengajuan:
    1. `TIDAK_MASUK`
    2. `SAKIT`
    3. `DINAS_LUAR`
    4. `LAINNYA`
* **Pilihan Metode**:
  - **Perlu Persetujuan (`PERLU_PERSETUJUAN`)**:
    - Pengajuan yang dikirimkan peserta akan berstatus `PENDING`.
    - Wajib ditinjau, dievaluasi lampirannya, dan disetujui/ditolak secara manual oleh Admin PKL atau Pembimbing Lapangan.
  - **Otomatis Disetujui (`OTOMATIS`)**:
    - Pengajuan yang dikirimkan peserta akan langsung berstatus `DISETUJUI` oleh bot/sistem saat disubmit.
    - Tetap tercatat di tabel pengajuan izin dengan keterangan disetujui otomatis, menghemat waktu operasional untuk izin yang bersifat deklaratif.
* **Penyimpanan Berkelanjutan & Audit**:
  - Rekam data mencatat siapa staf yang mengubah kebijakan approval dan waktu pembaruannya.

---

### 7. Skema Data & Relasi Database (Database Schema)

```mermaid
erDiagram
    PklPeserta ||--o{ PklPresensi : "memiliki riwayat presensi"
    PklPeserta ||--o{ PklPresensiIzin : "mengajukan permohonan izin"
    PklPeserta ||--o{ PklLogbook : "mengisi jurnal harian"
    
    PklPresensi ||--o{ PklPresensiLog : "mencatat jejak aktivitas"
    PklPresensi ||--o| PklPresensiKeterlambatan : "memiliki evaluasi keterlambatan"

    PklPresensiLokasi {
        uuid id PK
        string nama_lokasi
        float latitude
        float longitude
        int radius_meter
        boolean is_active
    }

    PklPresensiJadwal {
        uuid id PK
        int hari "0=Minggu, 1=Senin..6=Sabtu"
        time jam_masuk
        time jam_pulang
        int toleransi_menit
        string mode_kerja "WFO | WFH | NONAKTIF"
        boolean is_active
    }

    PklPresensiApproval {
        uuid id PK
        string jenis UK "TIDAK_MASUK | SAKIT | DINAS_LUAR"
        string metode "PERLU_PERSETUJUAN | OTOMATIS"
        uuid diubah_by_user_id
        timestamp updated_at
    }

    PklPresensiAuditLog {
        uuid id PK
        string aksi "VERIFIKASI | BATAL | LOKASI_UBAH | JADWAL_UBAH"
        uuid user_id
        string user_name
        json data_lama
        json data_baru
        timestamp created_at
    }
```

#### Rincian Tabel Utama:
1. `pkl_presensi`:
   - `id` (UUID), `peserta_id` (UUID, FK), `tanggal` (DATE, Server Asia/Jakarta).
   - `check_in_at`, `check_in_lat`, `check_in_lng`, `check_in_jarak`, `check_in_dalam_radius`, `check_in_foto_url`.
   - `leave_out_at`, `leave_out_kembali`, `leave_out_catatan`, `return_at`.
   - `check_out_at`, `check_out_lat`, `check_out_lng`, `check_out_jarak`, `check_out_dalam_radius`, `check_out_foto_url`.
   - `is_late` (Boolean), `menit_terlambat` (Int).
   - `verifikasi_status` (`PENDING`, `VERIFIED`, `INVALID`), `verified_by_user_id`, `verified_catatan`.
   - `is_manual` (Boolean), `manual_alasan`, `manual_by_user_id`.
2. `pkl_presensi_keterlambatan`:
   - `id` (UUID), `presensi_id` (UUID, FK), `menit_terlambat` (Int).
   - `status_proses` (`BELUM_DIPROSES`, `DITERIMA_DENGAN_ALASAN`, `DITOLAK`, `DIABAIKAN`).
   - `alasan_keterlambatan` (Text), `catatan_admin` (Text), `diproses_by_user_id` (UUID), `diproses_at` (Timestamp).
3. `pkl_presensi_izin`:
   - `id` (UUID), `peserta_id` (UUID, FK), `tanggal` (DATE mulai), `tanggal_selesai` (DATE selesai).
   - `jenis` (`SAKIT`, `TIDAK_MASUK`, `DINAS_LUAR`, `LAINNYA`).
   - `status` (`PENDING`, `DISETUJUI`, `DITOLAK`).
   - `alasan` (Text), `surat_url` (Varchar), `catatan_approval` (Text), `approved_by_user_id` (UUID).
4. `pkl_presensi_lokasi`:
   - `id` (UUID), `nama_lokasi`, `latitude`, `longitude`, `radius_meter`, `is_active`.
5. `pkl_presensi_jadwal`:
   - `id` (UUID), `hari` (0..6), `jam_masuk`, `jam_pulang`, `toleransi_menit`, `mode_kerja`, `is_active`.
6. `pkl_presensi_approval`:
   - `id` (UUID), `jenis` (Unique), `metode` (`PERLU_PERSETUJUAN`, `OTOMATIS`), `diubah_by_user_id`.
7. `pkl_presensi_audit_log`:
   - `id` (UUID), `aksi`, `deskripsi`, `user_id`, `user_name`, `data_lama` (JSON), `data_baru` (JSON), `ip_address`, `created_at`.

---

### 8. Kebutuhan Non-Fungsional (Non-Functional Requirements)

| Parameter | Spesifikasi Teknis & Standar |
| :--- | :--- |
| **Keamanan Akses (Access Control)** | Seluruh endpoint API administrasi dan pengaturan wajib melewati autentikasi JWT (`authenticateJwt`) dan validasi *permission* RBAC (`requirePermission`). |
| **Integritas Waktu Server** | Jam server terpusat WIB (*Asia/Jakarta*) digunakan untuk seluruh kalkulasi presensi, validasi jam masuk/pulang, dan batas toleransi (klien tidak dapat memanipulasi jam lokal perangkat). |
| **Auditabilitas & Akuntabilitas** | Setiap tindakan perubahan konfigurasi lokasi, jadwal, approval, serta aksi verifikasi/pembatalan wajib tercatat pada `pkl_presensi_audit_log` (bersifat *immutable* / tidak dapat dihapus). |
| **Performa & Responsivitas** | Pengambilan data rekap bulanan dan matriks kehadiran peserta dioptimasi dengan query pengelompokan (*aggregation indexing*) sehingga respon API $< 1.5$ detik untuk ratusan peserta. |
| **Penanganan Berkas Unggahan** | Berkas foto presensi dan surat izin disimpan di direktori upload terproteksi, diakses menggunakan URL bertoken sesi resmi (`uploadFileUrl`). |

---

### 9. Kriteria Penerimaan (Acceptance Criteria)

1. **Dashboard & Data Presensi**:
   - [x] Live counter pada dashboard menampilkan statistik kehadiran hari ini yang akurat dan sinkron dengan basis data.
   - [x] Admin dapat melakukan filter presensi harian per bidang dan per institusi asal sekolah/kampus.
   - [x] Modal detail menampilkan perbandingan foto check-in vs check-out, akurasi GPS, dan jarak terhadap titik kantor.
   - [x] Admin dapat membatalkan presensi (*Batalkan Presensi*) dengan mencantumkan alasan yang tersimpan di riwayat audit.
2. **Pengajuan Izin**:
   - [x] Permohonan izin berdurasi jamak (rentang tanggal) terhitung durasinya secara tepat tanpa melewati batas hari kalender.
   - [x] Tindakan Tolak Izin mewajibkan input alasan penolakan dan langsung memperbarui status di sisi peserta.
3. **Kelola Keterlambatan**:
   - [x] Hanya presensi dengan *check-in* melewati jam masuk acuan yang masuk ke daftar keterlambatan.
   - [x] Pemrosesan status keterlambatan tidak mengubah jam *check-in* asli yang dicatat peserta.
4. **Laporan & Ekspor**:
   - [x] Tampilan Matriks Harian menyajikan kode kehadiran (`H`, `T`, `S`, `I`, `D`, `A`, `L`) dengan kode warna yang jelas.
   - [x] Ekspor Excel menghasilkan berkas spreadsheet lengkap dengan persentase kehadiran dan ringkasan kehadiran.
5. **Pengaturan Presensi (Jadwal, Lokasi, Approval)**:
   - [x] Admin dapat menyetel jam masuk, batas toleransi, dan jam pulang per hari kerja.
   - [x] Admin dapat mengubah titik koordinat kantor dan radius geofence langsung dari peta interaktif.
   - [x] Pengujian geofence langsung (*uji lokasi*) memberikan hasil yang presisi (*Dalam Radius* / *Luar Radius*).
   - [x] Perubahan metode approval menjadi *OTOMATIS* membuat permohonan izin jenis tersebut langsung berstatus *DISETUJUI* saat dikirim peserta.
