"use client";

import { useEffect, useState } from "react";
import { Icon } from "../icons";
import { Alert, Button, Field, Modal, Select, TextArea, TextInput } from "../ui";
import { apiSend } from "@/lib/client";
import { fileToCompressedDataUrl } from "@/lib/image";
import { JENIS_IZIN } from "@/lib/permissions";
import { daysInclusive, wibDate } from "@/lib/time";

export function IzinModal({
  open,
  onClose,
  onSubmitted,
}: {
  open: boolean;
  onClose: () => void;
  onSubmitted: (message: string) => void;
}) {
  const [jenis, setJenis] = useState("SAKIT");
  const [tanggal, setTanggal] = useState(wibDate());
  const [tanggalSelesai, setTanggalSelesai] = useState(wibDate());
  const [waktuMulai, setWaktuMulai] = useState("");
  const [waktuSelesai, setWaktuSelesai] = useState("");
  const [alasan, setAlasan] = useState("");
  const [lampiran, setLampiran] = useState<string | null>(null);
  const [lampiranNama, setLampiranNama] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setJenis("SAKIT");
    setTanggal(wibDate());
    setTanggalSelesai(wibDate());
    setWaktuMulai("");
    setWaktuSelesai("");
    setAlasan("");
    setLampiran(null);
    setLampiranNama(null);
    setError(null);
  }, [open]);

  const durasi =
    tanggal && tanggalSelesai && tanggalSelesai >= tanggal
      ? daysInclusive(tanggal, tanggalSelesai)
      : 0;

  const pilihBerkas = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = await fileToCompressedDataUrl(file);
      setLampiran(data);
      setLampiranNama(file.name);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membaca lampiran.");
    }
  };

  const submit = async () => {
    setError(null);
    if (!alasan.trim()) return setError("Alasan/keterangan wajib diisi.");
    if (tanggalSelesai < tanggal) return setError("Tanggal selesai tidak boleh sebelum tanggal mulai.");
    if (jenis === "IZIN_SETENGAH_HARI" && (!waktuMulai || !waktuSelesai)) {
      return setError("Jam mulai dan jam selesai wajib diisi untuk izin setengah hari.");
    }
    if (jenis === "SAKIT" && !lampiran) {
      return setError("Lampiran surat/keterangan dokter wajib untuk izin Sakit.");
    }
    setSending(true);
    try {
      const res = await apiSend<{ status: string }>("/api/portal/izin", "POST", {
        jenis,
        tanggal,
        tanggal_selesai: tanggalSelesai,
        waktu_mulai: waktuMulai,
        waktu_selesai: waktuSelesai,
        alasan: alasan.trim(),
        lampiran,
      });
      onSubmitted(
        res.status === "DISETUJUI"
          ? "Pengajuan izin otomatis disetujui oleh sistem."
          : "Pengajuan izin terkirim dan menunggu persetujuan.",
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim pengajuan izin.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ajukan Izin"
      subtitle="Pengajuan izin presensi PKL/Magang"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            Batal
          </Button>
          <Button onClick={submit} disabled={sending}>
            {sending ? "Mengirim…" : "Kirim Pengajuan"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Jenis Izin" required>
          <Select value={jenis} onChange={(e) => setJenis(e.target.value)}>
            {JENIS_IZIN.map((j) => (
              <option key={j.kode} value={j.kode}>
                {j.label}
              </option>
            ))}
          </Select>
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field label="Tanggal Mulai" required>
            <TextInput type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
          </Field>
          <Field label="Tanggal Selesai" required>
            <TextInput
              type="date"
              value={tanggalSelesai}
              min={tanggal}
              onChange={(e) => setTanggalSelesai(e.target.value)}
            />
          </Field>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2 text-xs ring-1 ring-emerald-100">
          <span className="font-medium text-emerald-800">Durasi Izin</span>
          <span className="font-bold text-emerald-900">{durasi ? `${durasi} Hari` : "-"}</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Field
            label={`Waktu Mulai${jenis === "IZIN_SETENGAH_HARI" ? " (wajib untuk setengah hari)" : " (opsional)"}`}
          >
            <TextInput type="time" value={waktuMulai} onChange={(e) => setWaktuMulai(e.target.value)} />
          </Field>
          <Field
            label={`Waktu Selesai${jenis === "IZIN_SETENGAH_HARI" ? " (wajib untuk setengah hari)" : " (opsional)"}`}
          >
            <TextInput
              type="time"
              value={waktuSelesai}
              onChange={(e) => setWaktuSelesai(e.target.value)}
            />
          </Field>
        </div>

        <Field label="Alasan / Keterangan" required>
          <TextArea
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            placeholder="Tuliskan alasan izin secara jelas…"
          />
        </Field>

        <Field
          label={`Lampiran ${jenis === "SAKIT" ? "(wajib untuk Sakit)" : "(opsional)"}`}
          hint="Gambar JPG/PNG atau PDF, maksimal 6 MB."
        >
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50">
            <Icon name="camera" size={15} />
            <span className="truncate">{lampiranNama ?? "Pilih berkas lampiran…"}</span>
            <input
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(e) => pilihBerkas(e.target.files?.[0])}
            />
          </label>
        </Field>

        {error ? <Alert tone="danger">{error}</Alert> : null}
      </div>
    </Modal>
  );
}
