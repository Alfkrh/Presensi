-- Penyimpanan berkas unggahan (foto presensi, surat izin, jurnal, profil peserta)
-- di database agar persisten pada lingkungan serverless (seperti Vercel).

CREATE TABLE IF NOT EXISTS pkl_uploaded_files (
  path TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
