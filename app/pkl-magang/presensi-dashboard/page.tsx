"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { PresensiManualModal } from "@/components/PresensiManualModal";
import {
  Alert,
  Badge,
  Button,
  Card,
  cn,
  EmptyState,
  PageHeader,
  Spinner,
  StatCard,
} from "@/components/ui";
import { apiGet, copyToClipboard, useToast } from "@/lib/client";
import { hasPermission, useSession } from "@/lib/session";
import { Toast } from "@/components/ui";

type Summary = {
  tanggal: string;
  tanggalLabel: string;
  jamWib: string;
  libur: { aktif: boolean; label: string | null; keterangan: string | null };
  jadwal: { modeKerja: string; jamMasuk: string; jamPulang: string; toleransi: number };
  ringkasan: {
    totalPesertaAktif: number;
    sudahMasuk: number;
    belumPresensi: number;
    terlambatBelumDiproses: number;
    sedangIzinKeluar: number;
    sudahKembali: number;
    sudahPulang: number;
    alpha: number;
    tidakValid: number;
    manual: number;
  };
  jurnal: { sudahIsi: number; belumIsi: number; totalKegiatan: number };
};

export default function DashboardPresensiPage() {
  const { user } = useSession("admin");
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [manualOpen, setManualOpen] = useState(false);
  const [portalUrl, setPortalUrl] = useState("/pkl-magang/presensi-peserta");
  const { toast, showToast } = useToast();

  useEffect(() => {
    setPortalUrl(`${window.location.origin}/pkl-magang/presensi-peserta`);
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await apiGet<Summary>("/api/dashboard/summary");
      setData(res);
      setError(null);
      setUpdatedAt(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }).format(new Date()),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat ringkasan.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 30_000);
    return () => clearInterval(timer);
  }, [load]);

  const canManual = hasPermission(user, "pkl.presensi.manual");

  const stats = data
    ? [
        { label: "Total Peserta Aktif", value: data.ringkasan.totalPesertaAktif, icon: "users", tone: "emerald" },
        { label: "Sudah Presensi Masuk", value: data.ringkasan.sudahMasuk, icon: "check", tone: "teal" },
        { label: "Belum Presensi", value: data.ringkasan.belumPresensi, icon: "clock", tone: "amber" },
        {
          label: "Terlambat",
          hint: "Belum diproses",
          value: data.ringkasan.terlambatBelumDiproses,
          icon: "warning",
          tone: "orange",
        },
        { label: "Sedang Izin Keluar", value: data.ringkasan.sedangIzinKeluar, icon: "map", tone: "blue" },
        { label: "Sudah Kembali", value: data.ringkasan.sudahKembali, icon: "home", tone: "sky" },
        { label: "Sudah Presensi Pulang", value: data.ringkasan.sudahPulang, icon: "logout", tone: "violet" },
        { label: "Alpha", value: data.ringkasan.alpha, icon: "close", tone: "rose" },
        { label: "Tidak Valid", value: data.ringkasan.tidakValid, icon: "warning", tone: "red" },
        { label: "Presensi Manual", value: data.ringkasan.manual, icon: "edit", tone: "slate" },
      ]
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        icon="dashboard"
        title="Dashboard Presensi"
        description="Ringkasan kehadiran peserta PKL & Magang hari ini. Statistik dihitung server dalam WIB dan diperbarui otomatis."
        actions={
          <>
            <Button variant="secondary" icon="refresh" onClick={load}>
              Muat Ulang
            </Button>
            {canManual ? (
              <Button icon="plus" onClick={() => setManualOpen(true)}>
                Presensi Manual
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
        <Badge tone="green" dot>
          Auto-refresh 30 detik
        </Badge>
        <span>{data?.tanggalLabel ?? "—"}</span>
        {updatedAt ? <span>· Diperbarui {updatedAt} WIB</span> : null}
        {data ? (
          <span className="ml-auto inline-flex items-center gap-1.5">
            <Icon name="clock" size={13} />
            Jadwal hari ini: {data.jadwal.modeKerja} · {data.jadwal.jamMasuk}–{data.jadwal.jamPulang} WIB
          </span>
        ) : null}
      </div>

      {error ? <Alert tone="danger">{error}</Alert> : null}

      {data?.libur.aktif ? (
        <Alert tone="warning" title="Hari ini bukan hari presensi aktif">
          {data.libur.label ?? "Hari libur"}. {data.libur.keterangan}
        </Alert>
      ) : null}

      <Card className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
            <Icon name="external" size={18} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">Link Peserta (Presensi)</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Bagikan tautan portal kepada peserta PKL/Magang untuk presensi, izin, dan jurnal harian.
            </p>
            <code className="mt-2 block truncate rounded-lg bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-600 ring-1 ring-slate-200">
              {portalUrl}
            </code>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            variant="secondary"
            icon="copy"
            onClick={() =>
              copyToClipboard(portalUrl).then(
                () => showToast("Link portal tersalin."),
                () => showToast("Gagal menyalin link.", "error"),
              )
            }
          >
            Salin
          </Button>
          <a href={portalUrl} target="_blank" rel="noopener noreferrer">
            <Button icon="external">Buka</Button>
          </a>
        </div>
      </Card>

      {loading && !data ? (
        <Card>
          <Spinner label="Memuat ringkasan presensi…" />
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {stats.map((s) => (
            <StatCard
              key={s.label}
              label={s.label}
              value={s.value}
              icon={s.icon as never}
              tone={s.tone as never}
              hint={s.hint}
            />
          ))}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <Icon name="book" size={18} />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900">Jurnal Hari Ini</p>
                <p className="text-[11px] text-slate-500">
                  Keterisian logbook kegiatan peserta (hanya hari kerja).
                </p>
              </div>
            </div>
            <Link href="/pkl-magang/presensi-dashboard/jurnal-harian">
              <Button variant="soft" size="sm" icon="arrowRight">
                Buka Jurnal Harian
              </Button>
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[
              { label: "Sudah Isi", value: data?.jurnal.sudahIsi ?? "–", cls: "bg-emerald-50 text-emerald-800" },
              { label: "Belum Isi", value: data?.jurnal.belumIsi ?? "–", cls: "bg-amber-50 text-amber-800" },
              { label: "Total Kegiatan", value: data?.jurnal.totalKegiatan ?? "–", cls: "bg-sky-50 text-sky-800" },
            ].map((j) => (
              <div key={j.label} className={cn("rounded-xl px-3 py-2.5", j.cls)}>
                <p className="text-[11px] font-medium">{j.label}</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums">{j.value}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-slate-500">
            Jurnal hanya dapat diisi peserta pada hari yang sudah memiliki Presensi Masuk. Hari
            libur, cuti bersama, dan hari nonaktif tidak dihitung sebagai Belum Diisi.
          </p>
        </Card>

        <Card>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
              <Icon name="info" size={18} />
            </span>
            <p className="text-sm font-semibold text-slate-900">Catatan Operasional</p>
          </div>
          {data ? (
            <ul className="mt-3 space-y-2 text-[11px] leading-relaxed text-slate-600">
              <li className="flex gap-2">
                <Icon name="check" size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                Presensi manual wajib mencantumkan alasan dan tercatat pada audit log.
              </li>
              <li className="flex gap-2">
                <Icon name="check" size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                Keterlambatan dihitung server dari jam masuk acuan {data.jadwal.jamMasuk} WIB.
              </li>
              <li className="flex gap-2">
                <Icon name="check" size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                Presensi bertanda Tidak Valid tetap tampil pada laporan dan tidak dihapus.
              </li>
            </ul>
          ) : (
            <EmptyState title="Belum ada data" description="Statistik akan tampil setelah dimuat." />
          )}
        </Card>
      </div>

      <PresensiManualModal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        onSaved={() => {
          showToast("Presensi manual tersimpan.");
          load();
        }}
      />
      {toast ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </div>
  );
}
