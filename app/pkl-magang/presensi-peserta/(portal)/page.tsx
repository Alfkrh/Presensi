"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { CameraModal } from "@/components/portal/CameraModal";
import { IzinModal } from "@/components/portal/IzinModal";
import { Alert, Badge, Toast, cn } from "@/components/ui";
import { apiGet, apiSend, useToast } from "@/lib/client";
import { getCurrentPosition, geoErrorMessage, type GeoResult } from "@/lib/geolocation";

type Status = {
  jamWib: string;
  tanggalLabel: string;
  peserta: { nama: string; nomor_id: string; jenis: string; bidang: string } | null;
  hari: {
    modeKerja: string;
    jamMasuk: string;
    jamPulang: string;
    libur: boolean;
    namaLibur: string | null;
    keteranganMode: string;
  };
  lokasi: { nama: string; radius: number } | null;
  presensi: null | {
    masuk: string | null;
    keluar: string | null;
    kembali: string | null;
    pulang: string | null;
    isLate: boolean;
    menitTerlambat: number;
    verifikasiStatus: string;
    fotoMasuk: string | null;
    fotoPulang: string | null;
  };
  izin: null | {
    jenis: string;
    label: string;
    waktu: string | null;
    menutupMasuk: boolean;
    sampaiPulang: boolean;
  };
  badge: string;
  aksi: {
    masuk: boolean;
    izinKeluar: boolean;
    kembali: boolean;
    pulang: boolean;
    alasanTidakBisa: string | null;
  };
};

type PermState = "granted" | "denied" | "prompt" | "unknown";

async function queryPermission(name: "camera" | "geolocation"): Promise<PermState> {
  try {
    if (!navigator.permissions) return "unknown";
    const status = await navigator.permissions.query({ name: name as PermissionName });
    return status.state as PermState;
  } catch {
    return "unknown";
  }
}

export default function PortalPresensiPage() {
  const { toast, showToast } = useToast();
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [geo, setGeo] = useState<GeoResult | null>(null);
  const [camera, setCamera] = useState<null | "MASUK" | "PULANG">(null);
  const [izinOpen, setIzinOpen] = useState(false);
  const [perm, setPerm] = useState<{ camera: PermState; location: PermState }>({
    camera: "unknown",
    location: "unknown",
  });

  const load = useCallback(async () => {
    try {
      setStatus(await apiGet<Status>("/api/portal/status"));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat status presensi.");
    }
  }, []);

  const cekIzin = useCallback(async () => {
    const [cameraState, locationState] = await Promise.all([
      queryPermission("camera"),
      queryPermission("geolocation"),
    ]);
    setPerm({ camera: cameraState, location: locationState });
  }, []);

  useEffect(() => {
    load();
    cekIzin();
    const timer = setInterval(load, 30_000);
    return () => clearInterval(timer);
  }, [load, cekIzin]);

  const mintaIzin = async () => {
    setBusy("izin");
    setError(null);
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        stream.getTracks().forEach((t) => t.stop());
      }
      await getCurrentPosition();
      await cekIzin();
      showToast("Izin kamera dan lokasi aktif.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Izin diperlukan. Buka pengaturan browser lalu izinkan kamera dan lokasi.",
      );
      await cekIzin();
    } finally {
      setBusy(null);
    }
  };

  const mulaiAksi = async (aksi: "MASUK" | "PULANG") => {
    setBusy(`gps-${aksi}`);
    setError(null);
    try {
      const pos = await getCurrentPosition();
      setGeo(pos);
      setCamera(aksi);
    } catch (err) {
      setError(geoErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const aksiGps = async (aksi: "IZIN_KELUAR" | "KEMBALI") => {
    setBusy(aksi);
    setError(null);
    try {
      const pos = await getCurrentPosition();
      await apiSend("/api/portal/presensi", "POST", {
        aksi,
        lat: pos.lat,
        lng: pos.lng,
        accuracy: pos.accuracy,
        catatan: aksi === "IZIN_KELUAR" ? "Izin keluar sementara" : undefined,
      });
      showToast(aksi === "IZIN_KELUAR" ? "Izin keluar tercatat." : "Kembali ke kantor tercatat.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Aksi presensi gagal.");
    } finally {
      setBusy(null);
    }
  };

  const kirimFoto = async (foto: string) => {
    if (!camera || !geo) throw new Error("Lokasi GPS belum tersedia. Coba lagi.");
    await apiSend("/api/portal/presensi", "POST", {
      aksi: camera,
      lat: geo.lat,
      lng: geo.lng,
      accuracy: geo.accuracy,
      foto,
    });
    showToast(camera === "MASUK" ? "Presensi masuk tercatat." : "Presensi pulang tercatat.");
    await load();
  };

  const izinDitolak = perm.camera === "denied" || perm.location === "denied";
  const izinSiap = perm.camera === "granted" && perm.location === "granted";

  return (
    <div className="pb-4">
      <header className="rounded-b-3xl bg-gradient-to-b from-emerald-700 to-emerald-600 px-5 pb-14 pt-6 text-white shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-100">
              G-Apps Bapperida
            </p>
            <h1 className="mt-0.5 text-xl font-bold">Presensi</h1>
            <p className="mt-0.5 text-[11px] text-emerald-100">
              {status?.peserta?.nama ?? "Memuat…"} · {status?.peserta?.nomor_id ?? ""}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 px-2.5 py-1.5 text-right ring-1 ring-white/20">
            <p className="text-[9px] uppercase tracking-wide text-emerald-100">Server</p>
            <p className="font-mono text-xs font-bold tabular-nums">
              {status?.jamWib ?? "--:--"} WIB
            </p>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-emerald-100">{status?.tanggalLabel}</p>
      </header>

      <main className="-mt-10 space-y-3 px-4">
        <section
          className={cn(
            "rounded-2xl border p-3.5 shadow-sm",
            izinDitolak
              ? "border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40"
              : izinSiap
                ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40"
                : "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40",
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                  izinDitolak
                    ? "bg-rose-100 text-rose-700 dark:bg-rose-900 dark:text-rose-200"
                    : izinSiap
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-200"
                      : "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-200",
                )}
              >
                <Icon name={izinDitolak ? "warning" : "camera"} size={16} />
              </span>
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {izinDitolak
                    ? "Izin diperlukan"
                    : izinSiap
                      ? "Izin Kamera & Lokasi Siap"
                      : "Izin kamera & lokasi belum diverifikasi"}
                </p>
                <p className="mt-0.5 text-[10px] leading-relaxed text-slate-600 dark:text-slate-300">
                  {izinDitolak
                    ? "Kamera atau lokasi diblokir. Buka pengaturan situs di browser → izinkan Kamera dan Lokasi, lalu tekan Cek Ulang."
                    : izinSiap
                      ? "Perangkat siap melakukan presensi dengan foto dan GPS."
                      : "Tekan Aktifkan Izin untuk meminta akses kamera dan lokasi."}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={cekIzin}
              className="shrink-0 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              Cek Ulang
            </button>
          </div>
          {!izinSiap ? (
            <button
              type="button"
              onClick={mintaIzin}
              disabled={busy === "izin"}
              className="mt-2 w-full rounded-lg bg-slate-900 py-2 text-[11px] font-semibold text-white dark:bg-slate-100 dark:text-slate-900"
            >
              {busy === "izin" ? "Meminta izin…" : "Aktifkan Izin"}
            </button>
          ) : null}
        </section>

        {error ? <Alert tone="danger">{error}</Alert> : null}

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Status Presensi Hari Ini
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <Badge
                  tone={
                    status?.badge === "Tidak Hadir (Alpha)"
                      ? "red"
                      : status?.badge === "Belum Presensi Masuk"
                        ? "amber"
                        : status?.hari.libur
                          ? "slate"
                          : "green"
                  }
                >
                  {status?.badge ?? "Memuat…"}
                </Badge>
                {status?.presensi?.isLate ? (
                  <Badge tone="orange">Terlambat {status.presensi.menitTerlambat} mnt</Badge>
                ) : null}
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              Server: {status?.jamWib ?? "--:--"} WIB
            </span>
          </div>

          {status ? (
            <p className="mt-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                Jadwal Hari Ini:
              </span>{" "}
              {status.hari.keteranganMode} · {status.hari.jamMasuk}–{status.hari.jamPulang} WIB
              {status.lokasi ? ` · Radius ${status.lokasi.radius} m` : ""}
            </p>
          ) : null}

          <div className="mt-3 grid grid-cols-2 gap-2">
            {[
              { label: "Presensi Masuk", value: status?.presensi?.masuk, tone: "emerald" },
              { label: "Izin Keluar", value: status?.presensi?.keluar, tone: "amber" },
              { label: "Kembali", value: status?.presensi?.kembali, tone: "sky" },
              { label: "Presensi Pulang", value: status?.presensi?.pulang, tone: "violet" },
            ].map((box) => (
              <div
                key={box.label}
                className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/60"
              >
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  {box.label}
                </p>
                <p
                  className={cn(
                    "mt-0.5 font-mono text-sm font-bold tabular-nums",
                    box.value
                      ? box.tone === "emerald"
                        ? "text-emerald-700 dark:text-emerald-400"
                        : box.tone === "amber"
                          ? "text-amber-700 dark:text-amber-400"
                          : box.tone === "sky"
                            ? "text-sky-700 dark:text-sky-400"
                            : "text-violet-700 dark:text-violet-400"
                      : "text-slate-300 dark:text-slate-600",
                  )}
                >
                  {box.value ?? "-"}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-3 space-y-2">
            {status?.hari.libur ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <Icon name="info" size={13} className="mr-1 inline" />
                {status.hari.namaLibur ?? "Hari ini bukan hari presensi aktif"} — tombol presensi
                tidak ditampilkan.
              </div>
            ) : null}

            {status?.izin ? (
              <div className="rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-[11px] text-violet-800 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-200">
                <Icon name="mail" size={13} className="mr-1 inline" />
                Izin disetujui hari ini: {status.izin.label}
                {status.izin.waktu ? ` (${status.izin.waktu} WIB)` : ""}
                {status.presensi?.masuk && status.izin.sampaiPulang
                  ? " — presensi pulang tidak diwajibkan."
                  : ""}
              </div>
            ) : null}

            {status?.aksi.masuk ? (
              <button
                type="button"
                onClick={() => mulaiAksi("MASUK")}
                disabled={busy !== null}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm active:bg-emerald-700 disabled:opacity-60"
              >
                <Icon name="camera" size={18} />
                {busy === "gps-MASUK" ? "Mengambil lokasi…" : "Presensi Masuk"}
              </button>
            ) : null}

            {status?.aksi.izinKeluar || status?.aksi.kembali ? (
              <div
                className={cn(
                  "grid gap-2",
                  status?.aksi.izinKeluar && status?.aksi.kembali ? "grid-cols-2" : "grid-cols-1",
                )}
              >
                {status.aksi.izinKeluar ? (
                  <button
                    type="button"
                    onClick={() => aksiGps("IZIN_KELUAR")}
                    disabled={busy !== null}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-white active:bg-amber-600 disabled:opacity-60"
                  >
                    <Icon name="external" size={15} />
                    {busy === "IZIN_KELUAR" ? "Memproses…" : "Izin Keluar"}
                  </button>
                ) : null}
                {status.aksi.kembali ? (
                  <button
                    type="button"
                    onClick={() => aksiGps("KEMBALI")}
                    disabled={busy !== null}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 py-2.5 text-xs font-bold text-white active:bg-sky-700 disabled:opacity-60"
                  >
                    <Icon name="home" size={15} />
                    {busy === "KEMBALI" ? "Memproses…" : "Kembali ke Kantor"}
                  </button>
                ) : null}
              </div>
            ) : null}

            {status?.aksi.pulang ? (
              <button
                type="button"
                onClick={() => mulaiAksi("PULANG")}
                disabled={busy !== null}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-3 text-sm font-bold text-white shadow-sm active:bg-violet-700 disabled:opacity-60"
              >
                <Icon name="camera" size={18} />
                {busy === "gps-PULANG" ? "Mengambil lokasi…" : "Presensi Pulang"}
              </button>
            ) : null}

            {status?.aksi.alasanTidakBisa && !status.aksi.masuk ? (
              <p className="text-center text-[10px] text-slate-500 dark:text-slate-400">
                {status.aksi.alasanTidakBisa}
              </p>
            ) : null}

            {!status ? (
              <p className="py-4 text-center text-xs text-slate-400">Memuat status presensi…</p>
            ) : null}

            <button
              type="button"
              onClick={() => setIzinOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 py-2.5 text-xs font-bold text-sky-700 active:bg-sky-100 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-300"
            >
              <Icon name="mail" size={15} /> Ajukan Izin
            </button>
          </div>

          <p className="mt-3 border-t border-dashed border-slate-200 pt-2.5 text-[9px] leading-relaxed text-slate-500 dark:border-slate-700 dark:text-slate-400">
            Presensi Masuk dan Presensi Pulang memakai foto langsung dari kamera. Izin Keluar dan
            Kembali ke Kantor cukup memakai GPS terbaru. Waktu resmi selalu mengikuti server.
          </p>
        </section>
      </main>

      <CameraModal
        open={camera !== null}
        onClose={() => setCamera(null)}
        title={camera === "PULANG" ? "Foto Presensi Pulang — CHECK_OUT" : "Foto Presensi Masuk — CHECK_IN"}
        subtitle={
          geo
            ? `Lokasi ${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)} · akurasi ±${geo.accuracy} m`
            : undefined
        }
        submitLabel={camera === "PULANG" ? "Kirim Presensi Pulang" : "Kirim Presensi Masuk"}
        onSubmit={kirimFoto}
      />

      <IzinModal
        open={izinOpen}
        onClose={() => setIzinOpen(false)}
        onSubmitted={(message) => {
          showToast(message);
          load();
        }}
      />

      {toast ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </div>
  );
}
