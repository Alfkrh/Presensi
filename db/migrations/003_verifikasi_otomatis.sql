-- Presensi tidak lagi diverifikasi manual: setiap presensi langsung berstatus VERIFIED.
-- Verifikator hanya dapat menandai presensi sebagai TIDAK VALID (INVALID).
ALTER TABLE pkl_presensi ALTER COLUMN verifikasi_status SET DEFAULT 'VERIFIED';

UPDATE pkl_presensi
SET verifikasi_status = 'VERIFIED', updated_at = now()
WHERE verifikasi_status = 'PENDING';
