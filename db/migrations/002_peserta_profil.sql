-- Profil peserta tambahan untuk pengelolaan data peserta & login portal.
-- Nomor ID PKL/Magang dipakai sebagai username akun portal peserta.

ALTER TABLE pkl_peserta ADD COLUMN IF NOT EXISTS foto_url TEXT;
ALTER TABLE pkl_peserta ADD COLUMN IF NOT EXISTS surat_url TEXT;
ALTER TABLE pkl_peserta ADD COLUMN IF NOT EXISTS nohp TEXT;
ALTER TABLE pkl_peserta ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE pkl_peserta ADD COLUMN IF NOT EXISTS alamat TEXT;
ALTER TABLE pkl_peserta ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Izinkan status TIDAK_AKTIF (peserta dinonaktifkan tanpa menghapus riwayat).
ALTER TABLE pkl_peserta DROP CONSTRAINT IF EXISTS pkl_peserta_status_check;
ALTER TABLE pkl_peserta
  ADD CONSTRAINT pkl_peserta_status_check
  CHECK (status IN ('AKTIF', 'TIDAK_AKTIF', 'SELESAI'));
