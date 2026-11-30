"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { Badge, cn } from "@/components/ui";
import { apiGet } from "@/lib/client";
import { formatTanggal } from "@/lib/time";

type Riwayat = {
  peserta: { nama: string; nomor_id: string; jenis: string; bidang: string } | null;
  minggu: number;
  mingguLabel: string;
  rentangLabel: string;
  today: string;
  hari: Array<{
    tanggal: string;
    label: string;
    isToday: boolean;
    presensi: null | {
      masuk: string | null;
      keluar: string | null;
      kembali: string | null;
      pulang: string | null;
      isLate: boolean;
      status: string;
    };
    badge: string | null;
  }>;
  izin: Array<{
    id: string;
    jenisLabel: string;
    status: string;
    tanggal: string;
    tanggalSelesai: string;
    durasi: number;
    waktuMulai: string | null;
    waktuSelesai: string | null;
    alasan: string;
    catatanApproval: string | null;
    metode: string;
    diubahByName: string | null;
  }>;
  jumlahPending: number;
};

const STATUS_TONE: Record<string, "green" | "amber" | "red"> = {
  DISETUJUI: "green",
  PENDING: "amber",
  DITOLAK: "red",
};

export default function PortalRiwayatPage() {
  const [tab, setTab] = useState<"presensi" | "izin">("presensi");
  const [minggu, setMinggu] = useState(0);
  const [data, setData] = useState<Riwayat | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await apiGet<Riwayat>(`/api/portal/riwayat?minggu=${minggu}`));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat riwayat.");
    } finally {
      setLoading(false);
    }
  }, [minggu]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="pb-6">
      <header className="bg-gradient-to-b from-emerald-700 to-emerald-600 px-5 pb-5 pt-6 text-white">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-100">
              G-Apps Bapperida
            </p>
            <h1 className="mt-0.5 text-xl font-bold">Riwayat Aktivitas</h1>
            <p className="mt-0.5 text-[11px] text-emerald-100">
              {data?.peserta?.nama ?? ""} · {data?.peserta?.nomor_id ?? ""}
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1.5 text-[10px] font-semibold text-white ring-1 ring-white/25"
          >
            <Icon name="refresh" size={12} /> Segarkan
          </button>
        </div>
      </header>

      <main className="space-y-3 px-4 pt-4">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab("presensi")}
            className={cn(
              "rounded-lg py-2 text-xs font-semibold transition",
              tab === "presensi"
                ? "bg-white text-emerald-700 shadow-sm dark:bg-slate-900 dark:text-emerald-400"
                : "text-slate-500 dark:text-slate-400",
            )}
          >
            Presensi Kehadiran
          </button>
          <button
            type="button"
            onClick={() => setTab("izin")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition",
              tab === "izin"
                ? "bg-white text-emerald-700 shadow-sm dark:bg-slate-900 dark:text-emerald-400"
                : "text-slate-500 dark:text-slate-400",
            )}
          >
            Riwayat Pengajuan Izin
            <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
              {data?.izin.length ?? 0}
            </span>
          </button>
        </div>

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
            {error}
          </div>
        ) : null}

        {tab === "presensi" ? (
          <>
            <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMinggu((m) => Math.max(-26, m - 1))}
                  aria-label="Minggu sebelumnya"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-500 dark:border-slate-700"
                >
                  <Icon name="chevronLeft" size={15} />
                </button>
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1.5">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {data?.mingguLabel ?? "Minggu Ini"}
                    </p>
                    {data?.minggu === 0 ? <Badge tone="green">Aktif</Badge> : null}
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    {data?.rentangLabel ?? "—"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMinggu((m) => Math.min(4, m + 1))}
                  aria-label="Minggu berikutnya"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-500 dark:border-slate-700"
                >
                  <Icon name="chevronRight" size={15} />
                </button>
              </div>
            </section>

            {loading && !data ? (
              <p className="py-6 text-center text-[11px] text-slate-400">Memuat riwayat…</p>
            ) : (
              <div className="space-y-2">
                {data?.hari.map((d) => (
                  <section
                    key={d.tanggal}
                    className={cn(
                      "rounded-2xl border bg-white p-3.5 shadow-sm dark:bg-slate-900",
                      d.isToday
                        ? "border-emerald-300 ring-1 ring-emerald-100 dark:border-emerald-800 dark:ring-emerald-950"
                        : "border-slate-200 dark:border-slate-800",
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100">
                        {formatTanggal(d.tanggal, true)}
                      </p>
                      {d.badge ? (
                        <Badge
                          tone={
                            d.presensi?.pulang
                              ? "green"
                              : d.presensi
                                ? "blue"
                                : d.badge === "Tidak Ada Presensi"
                                  ? "slate"
                                  : "amber"
                          }
                        >
                          {d.badge}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="mt-2 grid grid-cols-4 gap-1.5">
                      {[
                        { label: "Masuk", value: d.presensi?.masuk, tone: "text-emerald-700 dark:text-emerald-400" },
                        { label: "Keluar", value: d.presensi?.keluar, tone: "text-amber-700 dark:text-amber-400" },
                        { label: "Kembali", value: d.presensi?.kembali, tone: "text-sky-700 dark:text-sky-400" },
                        { label: "Pulang", value: d.presensi?.pulang, tone: "text-violet-700 dark:text-violet-400" },
                      ].map((s) => (
                        <div
                          key={s.label}
                          className="rounded-lg bg-slate-50 px-1.5 py-1.5 text-center dark:bg-slate-800/70"
                        >
                          <p className="text-[9px] text-slate-500 dark:text-slate-400">{s.label}</p>
                          <p
                            className={cn(
                              "font-mono text-[11px] font-bold tabular-nums",
                              s.value ? s.tone : "text-slate-300 dark:text-slate-600",
                            )}
                          >
                            {s.value ?? "-"}
                          </p>
                        </div>
                      ))}
                    </div>
                    {d.presensi?.isLate ? (
                      <p className="mt-1.5 text-[9px] font-medium text-amber-700 dark:text-amber-400">
                        Terlambat — tercatat pada antrean Kelola Keterlambatan.
                      </p>
                    ) : null}
                  </section>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="space-y-2">
            {data?.izin.length ? (
              data.izin.map((i) => (
                <section
                  key={i.id}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        {i.jenisLabel}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                        {formatTanggal(i.tanggal)}
                        {i.tanggalSelesai !== i.tanggal ? ` — ${formatTanggal(i.tanggalSelesai)}` : ""}
                        {i.waktuMulai ? ` · ${i.waktuMulai}–${i.waktuSelesai ?? "…"} WIB` : ""}
                      </p>
                    </div>
                    <Badge tone={STATUS_TONE[i.status] ?? "slate"}>
                      {i.status === "DISETUJUI"
                        ? "Disetujui"
                        : i.status === "DITOLAK"
                          ? "Ditolak"
                          : "Pending"}
                    </Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge tone="blue">{i.durasi} Hari</Badge>
                    <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                      <Icon name="robot" size={12} />
                      {i.metode === "OTOMATIS" ? "Otomatis" : "Perlu Persetujuan"}
                    </span>
                  </div>
                  <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                    {i.alasan}
                  </p>
                  {i.status === "DITOLAK" && i.catatanApproval ? (
                    <p className="mt-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[10px] text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                      <strong>Catatan penolakan:</strong> {i.catatanApproval}
                    </p>
                  ) : null}
                  {i.status === "DISETUJUI" && i.catatanApproval ? (
                    <p className="mt-1.5 rounded-lg bg-emerald-50 px-2.5 py-2 text-[10px] text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <strong>Catatan:</strong> {i.catatanApproval}
                    </p>
                  ) : null}
                </section>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 py-10 text-center dark:border-slate-700">
                <Icon name="mail" size={24} className="mx-auto text-slate-300" />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Belum ada pengajuan izin.
                </p>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
