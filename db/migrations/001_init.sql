-- G-Apps Bapperida Kabupaten Bogor
-- Modul: Administrasi Presensi & Pengaturan Presensi PKL/Magang
-- Skema awal (PostgreSQL, UUID primary key)

CREATE TABLE IF NOT EXISTS pkl_bidang (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama TEXT NOT NULL UNIQUE,
  singkatan TEXT
);

CREATE TABLE IF NOT EXISTS app_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  nama TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('gapps_admin', 'pkl.admin', 'pembimbing', 'operator', 'peserta')),
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pkl_peserta (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nomor_id TEXT NOT NULL UNIQUE,
  nama TEXT NOT NULL,
  jenis TEXT NOT NULL CHECK (jenis IN ('PKL', 'MAGANG')),
  sekolah TEXT NOT NULL,
  jurusan TEXT,
  bidang_id UUID REFERENCES pkl_bidang(id),
  pembimbing_user_id UUID REFERENCES app_users(id),
  tanggal_mulai DATE NOT NULL,
  tanggal_selesai DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'AKTIF' CHECK (status IN ('AKTIF', 'SELESAI')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS peserta_id UUID REFERENCES pkl_peserta(id);

CREATE TABLE IF NOT EXISTS pkl_presensi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  peserta_id UUID NOT NULL REFERENCES pkl_peserta(id) ON DELETE CASCADE,
  tanggal DATE NOT NULL,
  check_in_at TIMESTAMPTZ,
  check_in_lat NUMERIC(10, 7),
  check_in_lng NUMERIC(10, 7),
  check_in_jarak INTEGER,
  check_in_akurasi INTEGER,
  check_in_dalam_radius BOOLEAN,
  check_in_foto_url TEXT,
  leave_out_at TIMESTAMPTZ,
  leave_out_kembali TIMESTAMPTZ,
  leave_out_catatan TEXT,
  return_at TIMESTAMPTZ,
  check_out_at TIMESTAMPTZ,
  check_out_lat NUMERIC(10, 7),
  check_out_lng NUMERIC(10, 7),
  check_out_jarak INTEGER,
  check_out_akurasi INTEGER,
  check_out_dalam_radius BOOLEAN,
  check_out_foto_url TEXT,
  is_late BOOLEAN NOT NULL DEFAULT FALSE,
  menit_terlambat INTEGER NOT NULL DEFAULT 0,
  verifikasi_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (verifikasi_status IN ('PENDING', 'VERIFIED', 'INVALID')),
  verified_by_user_id UUID REFERENCES app_users(id),
  verified_catatan TEXT,
  is_manual BOOLEAN NOT NULL DEFAULT FALSE,
  manual_alasan TEXT,
  manual_by_user_id UUID REFERENCES app_users(id),
  source TEXT NOT NULL DEFAULT 'APP' CHECK (source IN ('APP', 'MANUAL')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT pkl_presensi_peserta_tanggal_unique UNIQUE (peserta_id, tanggal)
);

CREATE INDEX IF NOT EXISTS idx_pkl_presensi_tanggal ON pkl_presensi (tanggal);
CREATE INDEX IF NOT EXISTS idx_pkl_presensi_peserta ON pkl_presensi (peserta_id);

CREATE TABLE IF NOT EXISTS pkl_presensi_keterlambatan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  presensi_id UUID NOT NULL UNIQUE REFERENCES pkl_presensi(id) ON DELETE CASCADE,
  menit_terlambat INTEGER NOT NULL DEFAULT 0,
  status_proses TEXT NOT NULL DEFAULT 'BELUM_DIPROSES'
    CHECK (status_proses IN ('BELUM_DIPROSES', 'DITERIMA_DENGAN_ALASAN', 'DITOLAK', 'DIABAIKAN')),
  alasan_keterlambatan TEXT,
  catatan_admin TEXT,
  diproses_by_user_id UUID REFERENCES app_users(id),
  diproses_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pkl_presensi_izin (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  peserta_id UUID NOT NULL REFERENCES pkl_peserta(id) ON DELETE CASCADE,
  tanggal DATE NOT NULL,
  tanggal_selesai DATE NOT NULL,
  waktu_mulai TIME,
  waktu_selesai TIME,
  jenis TEXT NOT NULL CHECK (jenis IN (
    'TIDAK_MASUK', 'SAKIT', 'CUTI', 'IZIN_SETENGAH_HARI', 'DATANG_TERLAMBAT',
    'PULANG_LEBIH_AWAL', 'IZIN_KELUAR', 'KAMPUS_SEKOLAH', 'PRIBADI', 'DARURAT', 'LAINNYA'
  )),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DISETUJUI', 'DITOLAK')),
  metode_saat_diajukan TEXT NOT NULL DEFAULT 'PERLU_PERSETUJUAN'
    CHECK (metode_saat_diajukan IN ('PERLU_PERSETUJUAN', 'OTOMATIS')),
  alasan TEXT NOT NULL,
  surat_url TEXT,
  catatan_approval TEXT,
  approved_by_user_id UUID REFERENCES app_users(id),
  diubah_by_user_id UUID REFERENCES app_users(id),
  diubah_by_name TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pkl_presensi_izin_peserta_tanggal ON pkl_presensi_izin (peserta_id, tanggal);
CREATE INDEX IF NOT EXISTS idx_pkl_presensi_izin_status ON pkl_presensi_izin (status);

CREATE TABLE IF NOT EXISTS pkl_presensi_lokasi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama_lokasi TEXT NOT NULL,
  alamat TEXT,
  latitude NUMERIC(10, 7) NOT NULL,
  longitude NUMERIC(10, 7) NOT NULL,
  radius_meter INTEGER NOT NULL DEFAULT 150,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pkl_presensi_jadwal (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hari INTEGER NOT NULL UNIQUE CHECK (hari BETWEEN 0 AND 6),
  mode_kerja TEXT NOT NULL DEFAULT 'NONAKTIF' CHECK (mode_kerja IN ('WFO', 'WFH', 'NONAKTIF')),
  jam_masuk TIME NOT NULL DEFAULT '07:30',
  jam_pulang TIME NOT NULL DEFAULT '16:00',
  toleransi_menit INTEGER NOT NULL DEFAULT 15,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pkl_presensi_approval (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  jenis TEXT NOT NULL UNIQUE CHECK (jenis IN (
    'TIDAK_MASUK', 'SAKIT', 'CUTI', 'IZIN_SETENGAH_HARI', 'DATANG_TERLAMBAT',
    'PULANG_LEBIH_AWAL', 'IZIN_KELUAR', 'KAMPUS_SEKOLAH', 'PRIBADI', 'DARURAT', 'LAINNYA'
  )),
  metode TEXT NOT NULL DEFAULT 'PERLU_PERSETUJUAN' CHECK (metode IN ('PERLU_PERSETUJUAN', 'OTOMATIS')),
  diubah_by_user_id UUID REFERENCES app_users(id),
  diubah_by_name TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pkl_presensi_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  aksi TEXT NOT NULL CHECK (aksi IN (
    'VERIFIKASI', 'BATAL', 'LOKASI_UBAH', 'JADWAL_UBAH', 'APPROVAL_UBAH',
    'MANUAL', 'KETERLAMBATAN', 'IZIN', 'JURNAL'
  )),
  deskripsi TEXT NOT NULL,
  user_id UUID,
  user_name TEXT,
  data_lama JSONB,
  data_baru JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pkl_presensi_audit_created ON pkl_presensi_audit_log (created_at DESC);

CREATE TABLE IF NOT EXISTS pkl_presensi_jurnal (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  peserta_id UUID NOT NULL REFERENCES pkl_peserta(id) ON DELETE CASCADE,
  tanggal DATE NOT NULL,
  jam_mulai TIME,
  jam_selesai TIME,
  uraian TEXT NOT NULL,
  output TEXT,
  foto_url TEXT,
  feedback TEXT,
  feedback_by_user_id UUID REFERENCES app_users(id),
  feedback_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pkl_presensi_jurnal_tanggal ON pkl_presensi_jurnal (tanggal);
CREATE INDEX IF NOT EXISTS idx_pkl_presensi_jurnal_peserta ON pkl_presensi_jurnal (peserta_id, tanggal);

-- Referensi hari libur dari modul Sistem & Hak Akses (read-only untuk modul ini)
CREATE TABLE IF NOT EXISTS sistem_hari_libur (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tanggal DATE NOT NULL UNIQUE,
  nama TEXT NOT NULL,
  jenis TEXT NOT NULL DEFAULT 'NASIONAL' CHECK (jenis IN ('NASIONAL', 'CUTI_BERSAMA'))
);
