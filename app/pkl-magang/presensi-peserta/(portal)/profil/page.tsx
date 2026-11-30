"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/icons";
import { Icon } from "@/components/icons";
import { Badge, Button, Modal, cn, Toast } from "@/components/ui";
import { apiGet, apiSend, useToast } from "@/lib/client";
import { getCurrentPosition } from "@/lib/geolocation";

type Profil = {
  id: string;
  nama: string;
  nomorId: string;
  jenis: string;
  jenisLabel: string;
  sekolah: string;
  jurusan: string | null;
  bidang: string;
  pembimbing: string | null;
  status: string;
  periode: string;
  username: string;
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

export default function PortalProfilPage() {
  const router = useRouter();
  const { toast, showToast } = useToast();
  const [profil, setProfil] = useState<Profil | null>(null);
  const [perm, setPerm] = useState<{ camera: PermState; location: PermState }>({
    camera: "unknown",
    location: "unknown",
  });
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [busy, setBusy] = useState(false);

  const cekIzin = useCallback(async () => {
    setPerm({
      camera: await queryPermission("camera"),
      location: await queryPermission("geolocation"),
    });
  }, []);

  useEffect(() => {
    apiGet<{ profil: Profil | null }>("/api/portal/profil")
      .then((res) => setProfil(res.profil))
      .catch(() => undefined);
    cekIzin();
  }, [cekIzin]);

  const mintaIzin = async () => {
    setBusy(true);
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        stream.getTracks().forEach((t) => t.stop());
      }
      await getCurrentPosition();
      await cekIzin();
      showToast("Izin kamera dan lokasi aktif.");
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "Izin diperlukan. Buka pengaturan browser lalu izinkan kamera dan lokasi.",
        "error",
      );
      await cekIzin();
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    await apiSend("/api/auth/logout", "POST").catch(() => undefined);
    router.replace("/masuk");
  };

  const izinSiap = perm.camera === "granted" && perm.location === "granted";
  const izinDitolak = perm.camera === "denied" || perm.location === "denied";

  return (
    <div className="pb-6">
      <header className="bg-gradient-to-b from-emerald-700 to-emerald-600 px-5 pb-8 pt-6 text-white">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-100">
          G-Apps Bapperida
        </p>
        <h1 className="mt-0.5 text-xl font-bold">Profil Peserta</h1>
      </header>

      <main className="-mt-4 space-y-3 px-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-xl font-bold text-emerald-800 ring-2 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-900">
              {profil?.nama
                .split(" ")
                .slice(0, 2)
                .map((n) => n[0])
                .join("")
                .toUpperCase() ?? "?"}
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                {profil?.nama ?? "Memuat…"}
              </p>
              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {profil?.nomorId ?? ""}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge tone="green" dot>
                  {profil?.status ?? "AKTIF"}
                </Badge>
                <Badge tone="blue">{profil?.jenisLabel ?? "Peserta"}</Badge>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-bold text-slate-900 dark:text-slate-100">Informasi Peserta</p>
          <dl className="mt-2 divide-y divide-slate-100 text-[11px] dark:divide-slate-800">
            {[
              ["Sekolah/Universitas", profil?.sekolah],
              ["Jurusan/Program Studi", profil?.jurusan || "-"],
              ["Bidang Penempatan", profil?.bidang],
              ["Periode PKL/Magang", profil?.periode],
              ["Pembimbing Lapangan", profil?.pembimbing || "-"],
            ].map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-3 py-2">
                <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                <dd className="max-w-[58%] text-right font-semibold text-slate-800 dark:text-slate-200">
                  {value || "-"}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section
          className={cn(
            "rounded-2xl border p-4 shadow-sm",
            izinDitolak
              ? "border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40"
              : izinSiap
                ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40"
                : "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40",
          )}
        >
          <div className="flex items-start gap-2">
            <Icon name={izinDitolak ? "warning" : "camera"} size={16} className="mt-0.5 text-slate-600 dark:text-slate-300" />
            <div className="flex-1">
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {izinDitolak
                  ? "Izin diperlukan"
                  : izinSiap
                    ? "Izin Kamera & Lokasi (GPS) Siap"
                    : "Izin kamera & lokasi belum diverifikasi"}
              </p>
              <p className="mt-0.5 text-[10px] leading-relaxed text-slate-600 dark:text-slate-300">
                {izinDitolak
                  ? "Buka pengaturan browser → Izin situs → Kamera/Lokasi → Izinkan. Setelah itu tekan Cek Ulang."
                  : "Portal memerlukan kamera untuk foto presensi dan GPS untuk validasi geofence."}
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={cekIzin}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Cek Ulang
                </button>
                {!izinSiap ? (
                  <button
                    type="button"
                    onClick={mintaIzin}
                    disabled={busy}
                    className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-[10px] font-semibold text-white disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900"
                  >
                    {busy ? "Meminta izin…" : "Aktifkan Izin"}
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </section>

        <button
          type="button"
          onClick={() => setConfirmLogout(true)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 py-3 text-xs font-bold text-rose-700 active:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <Icon name="logout" size={16} /> Keluar dari Sesi Presensi
        </button>
        <p className="pb-2 text-center text-[9px] text-slate-400">
          G-Apps Bapperida · Portal Presensi PKL &amp; Magang
        </p>
      </main>

      <Modal
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        title="Keluar dari Sesi Presensi"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmLogout(false)}>
              Batal
            </Button>
            <Button variant="danger" onClick={logout}>
              Keluar
            </Button>
          </>
        }
      >
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Anda akan keluar dari portal. Presensi yang sudah tercatat tetap tersimpan di server.
        </p>
      </Modal>

      {toast ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </div>
  );
}
