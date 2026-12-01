"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../icons";
import { Alert, Button, Modal, cn } from "../ui";
import { captureFrame } from "@/lib/image";

function cameraError(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === "NotAllowedError" || err.name === "SecurityError") {
      return "Izin kamera ditolak. Buka pengaturan browser → Izin situs → Kamera → Izinkan, lalu tekan Cek Ulang.";
    }
    if (err.name === "NotFoundError" || err.name === "OverconstrainedError") {
      return "Kamera tidak ditemukan pada perangkat ini.";
    }
    if (err.name === "NotReadableError") {
      return "Kamera sedang digunakan aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.";
    }
  }
  return "Kamera tidak dapat diakses. Periksa izin kamera perangkat Anda.";
}

export function CameraModal({
  open,
  onClose,
  title,
  subtitle,
  submitLabel,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  submitLabel: string;
  onSubmit: (photo: string) => Promise<void>;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setReady(false);
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setReady(false);
    stop();
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Peramban ini tidak mendukung akses kamera. Gunakan Chrome/Safari terbaru.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
        setReady(true);
      }
    } catch (err) {
      setError(cameraError(err));
    }
  }, [facing, stop]);

  useEffect(() => {
    if (!open) {
      stop();
      setPhoto(null);
      setError(null);
      return;
    }
    setPhoto(null);
    start();
    return () => stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, facing]);

  const ambil = () => {
    if (!videoRef.current) return;
    try {
      setPhoto(captureFrame(videoRef.current, 960, 0.72, facing === "user"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengambil foto.");
    }
  };

  const kirim = async () => {
    if (!photo) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(photo);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim presensi.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (submitting) return;
        onClose();
      }}
      title={title}
      subtitle={subtitle}
      size="sm"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon="refresh"
              onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}
              disabled={submitting}
            >
              {facing === "user" ? "Kamera Belakang" : "Kamera Depan"}
            </Button>
            {photo ? (
              <Button size="sm" onClick={kirim} disabled={submitting}>
                {submitting ? "Mengirim…" : submitLabel}
              </Button>
            ) : (
              <Button size="sm" icon="camera" onClick={ambil} disabled={!ready || submitting}>
                Ambil Foto
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-slate-900">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="Pratinjau foto presensi" className="h-full w-full object-contain" />
          ) : (
            <video
              ref={videoRef}
              playsInline
              autoPlay
              muted
              className={cn("h-full w-full object-contain", facing === "user" && "-scale-x-100")}
            />
          )}
          {!photo && !ready && !error ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-white/80">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              Menyiapkan kamera…
            </div>
          ) : null}
          {!photo ? (
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/40 px-3 py-2 text-[10px] text-white/80">
              <span>Kamera {facing === "user" ? "depan" : "belakang"}</span>
              <span>Foto dikompres otomatis</span>
            </div>
          ) : null}
        </div>

        {photo ? (
          <button
            type="button"
            onClick={() => {
              setPhoto(null);
              if (!ready) start();
            }}
            className={cn(
              "inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700",
            )}
          >
            <Icon name="camera" size={13} /> Ambil ulang foto
          </button>
        ) : null}

        {error ? <Alert tone="danger">{error}</Alert> : null}

        <p className="text-[10px] leading-relaxed text-slate-500">
          Presensi memakai foto langsung dari kamera. Pastikan wajah terlihat jelas dan Anda berada
          dalam area yang diizinkan. Waktu resmi selalu mengikuti server.
        </p>
      </div>
    </Modal>
  );
}
