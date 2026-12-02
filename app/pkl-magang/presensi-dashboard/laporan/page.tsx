"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { PresensiDetailModal } from "@/components/PresensiDetailModal";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Select,
  Spinner,
  StatCard,
  Tabs,
  TextInput,
  Toast,
  cn,
} from "@/components/ui";
import { apiGet, useClientToday, useToast } from "@/lib/client";
import { downloadCsv, downloadXlsx } from "@/lib/export";
import { hasPermission, useSession } from "@/lib/session";
import { BULAN, formatTanggal } from "@/lib/time";

type RekapRow = {
  pesertaId: string;
  nama: string;
  nomorId: string;
  jenis: string;
  sekolah: string;
  jurusan: string | null;
  bidang: string;
  statusPeserta: string;
  hariKerja: number;
  hadir: number;
  terlambat: number;
  tidakTerlambat: number;
  izin: number;
  tidakMasuk: number;
  alpha: number;
  tidakValid: number;
  manual: number;
  persentase: number;
};

type Cell = {
  kode: string;
  masuk: string | null;
  pulang: string | null;
  presensiId: string | null;
  keterangan: string | null;
};

type DetailRow = RekapRow & { sel: Record<string, Cell> };

type LaporanResponse = {
  dari: string;
  sampai: string;
  periodeLabel: string;
  tanggalList: Array<{ tanggal: string; label: string; workday: boolean }>;
  rows: RekapRow[] | DetailRow[];
  ringkasan: {
    hadir: number;
    terlambat: number;
    tidakTerlambat: number;
    izin: number;
    tidakMasuk: number;
    alpha: number;
    tidakValid: number;
    manual: number;
  };
  bidangList: Array<{ id: string; nama: string }>;
  catatanKaki: string;
};

type Filters = {
  mode: "bulanan" | "rentang";
  bulan: number;
  tahun: number;
  dari: string;
  sampai: string;
  nama: string;
  nomorId: string;
  sekolah: string;
  jurusan: string;
  bidang: string;
  statusPeserta: string;
};

const KODE_STYLE: Record<string, string> = {
  H: "bg-emerald-100 text-emerald-800 hover:bg-emerald-200",
  T: "bg-amber-100 text-amber-800 hover:bg-amber-200",
  S: "bg-sky-100 text-sky-800 hover:bg-sky-200",
  I: "bg-violet-100 text-violet-800 hover:bg-violet-200",
  D: "bg-indigo-100 text-indigo-800 hover:bg-indigo-200",
  A: "bg-rose-100 text-rose-800 hover:bg-rose-200",
  L: "bg-slate-200 text-slate-500",
};

const KODE_LABEL: Record<string, string> = {
  H: "Hadir tepat waktu",
  T: "Terlambat",
  S: "Sakit",
  I: "Izin tidak masuk",
  D: "Keperluan kampus/sekolah (dinas luar)",
  A: "Alpha / presensi tidak valid",
  L: "Libur",
};

export default function LaporanPresensiPage() {
  const { user } = useSession("admin");
  const { toast, showToast } = useToast();
  const today = useClientToday();
  const makeDefaults = (t: string | null): Filters => {
    if (!t) {
      return {
        mode: "bulanan",
        bulan: 1,
        tahun: 2026,
        dari: "2026-01-01",
        sampai: "2026-01-01",
        nama: "",
        nomorId: "",
        sekolah: "",
        jurusan: "",
        bidang: "",
        statusPeserta: "",
      };
    }
    const d = new Date(`${t}T12:00:00Z`);
    return {
      mode: "bulanan",
      bulan: d.getUTCMonth() + 1,
      tahun: d.getUTCFullYear(),
      dari: `${t.slice(0, 7)}-01`,
      sampai: t,
      nama: "",
      nomorId: "",
      sekolah: "",
      jurusan: "",
      bidang: "",
      statusPeserta: "",
    };
  };
  const [tab, setTab] = useState<"rekap" | "detail">("rekap");
  const [f, setF] = useState<Filters>(() => makeDefaults(null));
  const [applied, setApplied] = useState<Filters>(() => makeDefaults(null));
  const initialized = useRef(false);

  useEffect(() => {
    if (!today || initialized.current) return;
    initialized.current = true;
    setPrintDate(today);
    const next = makeDefaults(today);
    setF(next);
    setApplied(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);
  const [rekap, setRekap] = useState<LaporanResponse | null>(null);
  const [detail, setDetail] = useState<LaporanResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [detailCell, setDetailCell] = useState<{ pesertaId: string; tanggal: string } | null>(null);
  const [pesertaModal, setPesertaModal] = useState<RekapRow | null>(null);
  const [rincian, setRincian] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [printDate, setPrintDate] = useState("");
  const printRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const base = new URLSearchParams({
      mode: applied.mode,
      bulan: String(applied.bulan),
      tahun: String(applied.tahun),
      dari: applied.dari,
      sampai: applied.sampai,
      nama: applied.nama,
      nomorId: applied.nomorId,
      sekolah: applied.sekolah,
      jurusan: applied.jurusan,
      bidang: applied.bidang,
      statusPeserta: applied.statusPeserta,
    });
    try {
      const [r, d] = await Promise.all([
        apiGet<LaporanResponse>(`/api/laporan?tab=rekap&${base.toString()}`),
        apiGet<LaporanResponse>(`/api/laporan?tab=detail&${base.toString()}`),
      ]);
      setRekap(r);
      setDetail(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat laporan.");
    } finally {
      setLoading(false);
    }
  }, [applied, refreshKey]);

  useEffect(() => {
    load();
  }, [load]);

  const rekapRows = (rekap?.rows ?? []) as RekapRow[];
  const detailRows = (detail?.rows ?? []) as DetailRow[];
  const tanggalList = detail?.tanggalList ?? rekap?.tanggalList ?? [];
  const canExport = hasPermission(user, "pkl.presensi.export");

  const exportRekapColumns = [
    { key: "no", label: "No" },
    { key: "nama", label: "Nama Peserta" },
    { key: "nomorId", label: "Nomor ID" },
    { key: "sekolah", label: "Sekolah/Universitas" },
    { key: "bidang", label: "Bidang" },
    { key: "statusPeserta", label: "Status Peserta" },
    { key: "hariKerja", label: "Hari Kerja" },
    { key: "hadir", label: "Hadir" },
    { key: "terlambat", label: "Terlambat" },
    { key: "tidakTerlambat", label: "Tidak Terlambat" },
    { key: "izin", label: "Izin" },
    { key: "tidakMasuk", label: "Tidak Masuk" },
    { key: "alpha", label: "Alpha" },
    { key: "tidakValid", label: "Tidak Valid" },
    { key: "manual", label: "Presensi Manual" },
    { key: "persentase", label: "Kehadiran (%)" },
  ];

  const rekapExportData = rekapRows.map((r, i) => ({ ...r, no: i + 1 }));

  const detailExportColumns = [
    { key: "no", label: "No" },
    { key: "nama", label: "Nama Peserta" },
    { key: "nomorId", label: "Nomor ID" },
    { key: "bidang", label: "Bidang" },
    { key: "hadir", label: "Hadir" },
    { key: "terlambat", label: "Terlambat" },
    { key: "alpha", label: "Alpha" },
    { key: "persentase", label: "Kehadiran (%)" },
    ...tanggalList.map((t) => ({ key: `t_${t.tanggal}`, label: t.label })),
  ];

  const detailExportData = detailRows.map((r, i) => {
    const base: Record<string, string | number> = {
      no: i + 1,
      nama: r.nama,
      nomorId: r.nomorId,
      bidang: r.bidang,
      hadir: r.hadir,
      terlambat: r.terlambat,
      alpha: r.alpha,
      persentase: r.persentase,
    };
    for (const t of tanggalList) {
      const cell = r.sel?.[t.tanggal];
      base[`t_${t.tanggal}`] = cell?.kode ? `${cell.kode}${cell.masuk ? ` ${cell.masuk}` : ""}` : "";
    }
    return base;
  });

  const doExport = async (kind: "xlsx" | "csv") => {
    setExportOpen(false);
    const isRekap = tab === "rekap";
    const columns = isRekap ? exportRekapColumns : detailExportColumns;
    const rows = isRekap ? rekapExportData : detailExportData;
    const fileName = `Laporan-Presensi-${isRekap ? "Rekap" : "Detail"}-${applied.dari}-${applied.sampai}`;
    if (!rows.length) {
      showToast("Tidak ada data untuk diekspor.", "error");
      return;
    }
    try {
      if (kind === "xlsx") await downloadXlsx(`${fileName}.xlsx`, "Laporan Presensi", columns, rows);
      else downloadCsv(`${fileName}.csv`, columns, rows);
      showToast(`Ekspor ${kind.toUpperCase()} berhasil.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal mengekspor data.", "error");
    }
  };

  const cetak = () => {
    if (!rekapRows.length) {
      showToast("Tidak ada data untuk dicetak.", "error");
      return;
    }
    window.print();
  };

  const summary = rekap?.ringkasan;

  return (
    <div className="space-y-5">
      <div className="no-print space-y-5">
        <PageHeader
          icon="chart"
          title="Laporan Presensi"
          description="Rekapitulasi kehadiran dan matriks harian peserta PKL/Magang, siap diekspor dan dicetak dalam format resmi A4 landscape."
          actions={
            canExport ? (
              <>
                <div className="relative">
                  <Button variant="secondary" icon="download" onClick={() => setExportOpen((v) => !v)}>
                    Export
                  </Button>
                  {exportOpen ? (
                    <div className="absolute right-0 z-20 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                      <button
                        type="button"
                        onClick={() => doExport("xlsx")}
                        className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs hover:bg-slate-50"
                      >
                        <Icon name="download" size={14} /> Excel (.xlsx)
                      </button>
                      <button
                        type="button"
                        onClick={() => doExport("csv")}
                        className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs hover:bg-slate-50"
                      >
                        <Icon name="download" size={14} /> CSV (.csv)
                      </button>
                    </div>
                  ) : null}
                </div>
                <Button icon="print" onClick={cetak}>
                  Cetak Laporan
                </Button>
              </>
            ) : undefined
          }
        />

        {error ? <Alert tone="danger">{error}</Alert> : null}

        <div className="flex snap-x gap-3 overflow-x-auto pb-1 [scrollbar-width:thin]">
          <div className="min-w-[150px] flex-1 snap-start">
            <StatCard label="Jumlah Hadir" value={summary?.hadir ?? 0} icon="check" tone="emerald" small />
          </div>
          <div className="min-w-[150px] flex-1 snap-start">
            <StatCard label="Terlambat" value={summary?.terlambat ?? 0} icon="clock" tone="amber" small />
          </div>
          <div className="min-w-[150px] flex-1 snap-start">
            <StatCard label="Tidak Terlambat" value={summary?.tidakTerlambat ?? 0} icon="check" tone="teal" small />
          </div>
          <div className="min-w-[150px] flex-1 snap-start">
            <StatCard label="Izin" value={summary?.izin ?? 0} icon="mail" tone="violet" small />
          </div>
          <div className="min-w-[150px] flex-1 snap-start">
            <StatCard label="Tidak Masuk" value={summary?.tidakMasuk ?? 0} icon="close" tone="orange" small />
          </div>
          <div className="min-w-[150px] flex-1 snap-start">
            <StatCard label="Alpha" value={summary?.alpha ?? 0} icon="warning" tone="rose" small />
          </div>
          <div className="min-w-[150px] flex-1 snap-start">
            <StatCard label="Tidak Valid" value={summary?.tidakValid ?? 0} icon="warning" tone="red" small />
          </div>
          <div className="min-w-[150px] flex-1 snap-start">
            <StatCard label="Presensi Manual" value={summary?.manual ?? 0} icon="edit" tone="slate" small />
          </div>
        </div>

        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              {[
                { key: "bulanan", label: "Bulanan" },
                { key: "rentang", label: "Rentang Tanggal" },
              ].map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setF({ ...f, mode: m.key as Filters["mode"] })}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-semibold",
                    f.mode === m.key ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500",
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {f.mode === "bulanan" ? (
              <>
                <Field label="Bulan" className="w-36">
                  <Select value={f.bulan} onChange={(e) => setF({ ...f, bulan: Number(e.target.value) })}>
                    {BULAN.map((b, i) => (
                      <option key={b} value={i + 1}>
                        {b}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Tahun" className="w-28">
                  <Select value={f.tahun} onChange={(e) => setF({ ...f, tahun: Number(e.target.value) })}>
                    {[2024, 2025, 2026, 2027, 2028].map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </Select>
                </Field>
              </>
            ) : (
              <>
                <Field label="Dari" className="w-40">
                  <TextInput type="date" value={f.dari} onChange={(e) => setF({ ...f, dari: e.target.value })} />
                </Field>
                <Field label="Sampai" className="w-40">
                  <TextInput
                    type="date"
                    value={f.sampai}
                    onChange={(e) => setF({ ...f, sampai: e.target.value })}
                  />
                </Field>
              </>
            )}
          </div>

          <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Nama peserta">
              <TextInput value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} placeholder="Cari nama…" />
            </Field>
            <Field label="Nomor ID">
              <TextInput value={f.nomorId} onChange={(e) => setF({ ...f, nomorId: e.target.value })} placeholder="PKL-2026-…" />
            </Field>
            <Field label="Sekolah / Universitas">
              <TextInput value={f.sekolah} onChange={(e) => setF({ ...f, sekolah: e.target.value })} />
            </Field>
            <Field label="Jurusan / Prodi">
              <TextInput value={f.jurusan} onChange={(e) => setF({ ...f, jurusan: e.target.value })} />
            </Field>
            <Field label="Bidang">
              <Select value={f.bidang} onChange={(e) => setF({ ...f, bidang: e.target.value })}>
                <option value="">Semua bidang</option>
                {rekap?.bidangList.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nama}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status peserta">
              <Select value={f.statusPeserta} onChange={(e) => setF({ ...f, statusPeserta: e.target.value })}>
                <option value="">Semua status</option>
                <option value="AKTIF">Aktif</option>
                <option value="SELESAI">Selesai</option>
              </Select>
            </Field>
            <div className="flex items-end gap-2 sm:col-span-2">
              <Button
                onClick={() => {
                  setApplied({ ...f });
                  setRefreshKey((k) => k + 1);
                }}
              >
                Terapkan Filter
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  const next = makeDefaults(today);
                  setF(next);
                  setApplied(next);
                  setRefreshKey((k) => k + 1);
                }}
              >
                Reset
              </Button>
            </div>
          </div>
          <p className="mt-3 text-[11px] text-slate-500">
            Periode laporan: <strong>{rekap?.periodeLabel ?? "—"}</strong> ·{" "}
            {tanggalList.length} tanggal · {rekapRows.length} peserta
          </p>
        </Card>

        <Card padded={false}>
          <div className="px-4 pt-3">
            <Tabs
              items={[
                { key: "rekap", label: "Data Rekap" },
                { key: "detail", label: "Data Detail" },
              ]}
              active={tab}
              onChange={(k) => setTab(k as "rekap" | "detail")}
            />
          </div>

          {loading ? (
            <Spinner label="Memuat laporan…" />
          ) : tab === "rekap" ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1080px] text-left text-sm">
                <thead>
                  <tr className="border-y border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                    <th className="px-3 py-2.5 font-semibold">No</th>
                    <th className="px-3 py-2.5 font-semibold">Nama Peserta</th>
                    <th className="px-3 py-2.5 font-semibold">ID</th>
                    <th className="px-3 py-2.5 font-semibold">Bidang</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-3 py-2.5 text-center font-semibold">Hari Kerja</th>
                    <th className="px-3 py-2.5 text-center font-semibold">Hadir</th>
                    <th className="px-3 py-2.5 text-center font-semibold">Terlambat</th>
                    <th className="px-3 py-2.5 text-center font-semibold">Tidak Hadir</th>
                    <th className="px-3 py-2.5 text-center font-semibold">Izin</th>
                    <th className="px-3 py-2.5 text-center font-semibold">Tidak Valid</th>
                    <th className="px-3 py-2.5 text-center font-semibold">Manual</th>
                    <th className="px-3 py-2.5 text-center font-semibold">Kehadiran</th>
                  </tr>
                </thead>
                <tbody>
                  {rekapRows.length ? (
                    rekapRows.map((r, i) => (
                      <tr
                        key={r.pesertaId}
                        onClick={() => {
                          setPesertaModal(r);
                          setRincian(false);
                        }}
                        className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-emerald-50/40"
                      >
                        <td className="px-3 py-2.5 text-[11px] tabular-nums text-slate-500">{i + 1}</td>
                        <td className="px-3 py-2.5 text-[12px] font-semibold text-slate-800">{r.nama}</td>
                        <td className="px-3 py-2.5">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] text-slate-600">
                            {r.nomorId}
                          </span>
                        </td>
                        <td className="max-w-[200px] px-3 py-2.5">
                          <p className="truncate text-[11px] text-slate-600">{r.bidang}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge tone={r.statusPeserta === "AKTIF" ? "green" : "slate"}>
                            {r.statusPeserta === "AKTIF" ? "Aktif" : "Selesai"}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 text-center text-[11px] tabular-nums">{r.hariKerja}</td>
                        <td className="px-3 py-2.5 text-center text-[11px] font-semibold tabular-nums text-emerald-700">
                          {r.hadir}
                        </td>
                        <td className="px-3 py-2.5 text-center text-[11px] tabular-nums text-amber-700">
                          {r.terlambat}
                        </td>
                        <td className="px-3 py-2.5 text-center text-[11px] tabular-nums text-rose-700">
                          {r.alpha}
                        </td>
                        <td className="px-3 py-2.5 text-center text-[11px] tabular-nums text-violet-700">
                          {r.izin}
                        </td>
                        <td className="px-3 py-2.5 text-center text-[11px] tabular-nums">{r.tidakValid}</td>
                        <td className="px-3 py-2.5 text-center text-[11px] tabular-nums">{r.manual}</td>
                        <td className="px-3 py-2.5 text-center">
                          <Badge tone={r.persentase >= 80 ? "green" : r.persentase >= 50 ? "amber" : "red"}>
                            {r.persentase}%
                          </Badge>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={13}>
                        <EmptyState title="Tidak ada data" description="Ubah filter laporan untuk menampilkan data." />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1200px] border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-50 text-[9px] uppercase tracking-wide text-slate-500">
                    <th className="sticky left-0 z-10 border-b border-slate-200 bg-slate-50 px-3 py-2 text-left font-semibold">
                      Nama Peserta
                    </th>
                    <th className="border-b border-slate-200 px-2 py-2 text-center font-semibold">Hadir</th>
                    {tanggalList.map((t) => (
                      <th
                        key={t.tanggal}
                        className={cn(
                          "border-b border-slate-200 px-1 py-2 text-center font-semibold",
                          !t.workday && "text-slate-400",
                        )}
                        title={formatTanggal(t.tanggal, true)}
                      >
                        {t.label.split("/")[0]}
                        <span className="block text-[8px] font-normal uppercase">
                          {new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "UTC" }).format(
                            new Date(`${t.tanggal}T12:00:00Z`),
                          )}
                        </span>
                      </th>
                    ))}
                    <th className="border-b border-slate-200 px-2 py-2 text-center font-semibold">%</th>
                  </tr>
                </thead>
                <tbody>
                  {detailRows.map((r) => (
                    <tr key={r.pesertaId} className="border-b border-slate-100">
                      <td className="sticky left-0 z-10 max-w-[220px] border-r border-slate-100 bg-white px-3 py-1.5">
                        <p className="truncate text-[11px] font-semibold text-slate-800">{r.nama}</p>
                        <p className="font-mono text-[9px] text-slate-400">{r.nomorId}</p>
                      </td>
                      <td className="px-2 py-1.5 text-center text-[11px] font-semibold text-emerald-700">
                        {r.hadir}
                      </td>
                      {tanggalList.map((t) => {
                        const cell = r.sel?.[t.tanggal];
                        const kode = cell?.kode ?? "";
                        return (
                          <td key={t.tanggal} className="px-0.5 py-1 text-center">
                            {kode ? (
                              <button
                                type="button"
                                title={`${formatTanggal(t.tanggal)} · ${cell?.keterangan ?? KODE_LABEL[kode] ?? kode}${
                                  cell?.masuk ? ` · Masuk ${cell.masuk}` : ""
                                }${cell?.pulang ? ` · Pulang ${cell.pulang}` : ""}`}
                                onClick={() => {
                                  if (cell?.presensiId) setDetailCell({ pesertaId: r.pesertaId, tanggal: t.tanggal });
                                }}
                                className={cn(
                                  "inline-flex w-8 flex-col items-center rounded px-0.5 py-0.5 leading-tight",
                                  KODE_STYLE[kode] ?? "bg-slate-100 text-slate-600",
                                  cell?.presensiId ? "cursor-pointer" : "cursor-default",
                                )}
                              >
                                <span className="text-[10px] font-bold">{kode}</span>
                                {cell?.masuk ? (
                                  <span className="text-[7px] font-medium tabular-nums">{cell.masuk}</span>
                                ) : null}
                                {cell?.pulang ? (
                                  <span className="text-[7px] font-medium tabular-nums opacity-80">
                                    {cell.pulang}
                                  </span>
                                ) : null}
                              </button>
                            ) : (
                              <span className="inline-block w-8 text-slate-300">·</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-2 py-1.5 text-center text-[10px] font-semibold">{r.persentase}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!detailRows.length ? (
                <EmptyState title="Tidak ada data" description="Ubah filter laporan untuk menampilkan matriks." />
              ) : null}
            </div>
          )}
        </Card>

        <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
          <span className="font-semibold text-slate-600">Keterangan kode:</span>
          {Object.entries(KODE_LABEL).map(([kode, label]) => (
            <span key={kode} className="inline-flex items-center gap-1">
              <span className={cn("rounded px-1.5 py-0.5 text-[9px] font-bold", KODE_STYLE[kode])}>{kode}</span>
              {label}
            </span>
          ))}
        </div>
        <p className="text-[11px] text-slate-500">{rekap?.catatanKaki}</p>
      </div>

      {/* Area cetak resmi */}
      <div ref={printRef} className="hidden print:block print-area text-slate-900">
        <div className="mb-3 flex items-center gap-4 border-b-4 border-double border-slate-900 pb-3">
          <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-slate-900 text-center text-[8px] font-bold leading-tight">
            PEMKAB
            <br />
            BOGOR
          </div>
          <div className="text-center">
            <p className="text-[13px] font-bold uppercase">Pemerintah Kabupaten Bogor</p>
            <p className="text-[12px] font-bold uppercase">
              Badan Perencanaan Pembangunan, Riset dan Inovasi Daerah
            </p>
            <p className="text-[10px]">
              Komplek Perkantoran Pemerintah Kabupaten Bogor, Cibinong · (021) 8750000
            </p>
          </div>
        </div>
        <div className="mb-2 text-center">
          <p className="text-[13px] font-bold uppercase underline">Laporan Presensi PKL &amp; Magang</p>
          <p className="text-[10px]">
            Periode: {rekap?.periodeLabel} · Dicetak: {formatTanggal(printDate || applied.sampai, true)} · Kode: H, T, S,
            I, D, A, L
          </p>
        </div>
        {tab === "rekap" ? (
          <table className="w-full border-collapse text-[8px]">
            <thead>
              <tr>
                {["No", "Nama", "ID", "Bidang", "Status", "Hari Kerja", "Hadir", "Terlambat", "Izin", "Alpha", "Tidak Valid", "Manual", "%"].map(
                  (h) => (
                    <th key={h} className="border border-slate-700 px-1 py-1 text-left">
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {rekapRows.map((r, i) => (
                <tr key={r.pesertaId}>
                  <td className="border border-slate-400 px-1 py-0.5">{i + 1}</td>
                  <td className="border border-slate-400 px-1 py-0.5">{r.nama}</td>
                  <td className="border border-slate-400 px-1 py-0.5">{r.nomorId}</td>
                  <td className="border border-slate-400 px-1 py-0.5">{r.bidang}</td>
                  <td className="border border-slate-400 px-1 py-0.5">{r.statusPeserta}</td>
                  <td className="border border-slate-400 px-1 py-0.5 text-center">{r.hariKerja}</td>
                  <td className="border border-slate-400 px-1 py-0.5 text-center">{r.hadir}</td>
                  <td className="border border-slate-400 px-1 py-0.5 text-center">{r.terlambat}</td>
                  <td className="border border-slate-400 px-1 py-0.5 text-center">{r.izin}</td>
                  <td className="border border-slate-400 px-1 py-0.5 text-center">{r.alpha}</td>
                  <td className="border border-slate-400 px-1 py-0.5 text-center">{r.tidakValid}</td>
                  <td className="border border-slate-400 px-1 py-0.5 text-center">{r.manual}</td>
                  <td className="border border-slate-400 px-1 py-0.5 text-center">{r.persentase}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full border-collapse text-[6.5px]">
            <thead>
              <tr>
                <th className="border border-slate-700 px-0.5 py-0.5 text-left">Nama</th>
                {tanggalList.map((t) => (
                  <th key={t.tanggal} className="border border-slate-700 px-0.5 py-0.5">
                    {t.label.split("/")[0]}
                  </th>
                ))}
                <th className="border border-slate-700 px-0.5 py-0.5">%</th>
              </tr>
            </thead>
            <tbody>
              {detailRows.map((r) => (
                <tr key={r.pesertaId}>
                  <td className="border border-slate-400 px-0.5 py-0.5">{r.nama}</td>
                  {tanggalList.map((t) => (
                    <td key={t.tanggal} className="border border-slate-400 px-0.5 py-0.5 text-center">
                      {r.sel?.[t.tanggal]?.kode ?? ""}
                    </td>
                  ))}
                  <td className="border border-slate-400 px-0.5 py-0.5 text-center">{r.persentase}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-1 text-[7px] text-slate-600">
          Catatan: Presensi bertanda Tidak Valid (A) tetap ditampilkan pada laporan dan tidak dihapus.
          Hari libur nasional, cuti bersama, serta hari nonaktif ditandai L.
        </p>
        <div className="mt-6 flex justify-between text-[9px]">
          <div className="text-center">
            <p>Mengetahui,</p>
            <p className="font-semibold">Kepala BAPPERIDA Kabupaten Bogor</p>
            <div className="h-14" />
            <p className="border-t border-slate-500 px-8 pt-0.5">……………………………………</p>
            <p>NIP. ……………………………</p>
          </div>
          <div className="text-center">
            <p>Cibinong, {formatTanggal(printDate || applied.sampai)}</p>
            <p className="font-semibold">Pengelola PKL &amp; Magang</p>
            <div className="h-14" />
            <p className="border-t border-slate-500 px-8 pt-0.5">……………………………………</p>
            <p>NIP. ……………………………</p>
          </div>
        </div>
      </div>

      <PresensiDetailModal
        open={!!detailCell}
        onClose={() => setDetailCell(null)}
        pesertaId={detailCell?.pesertaId ?? null}
        tanggal={detailCell?.tanggal ?? applied.dari}
        canVerify={hasPermission(user, "pkl.presensi.verify")}
        canCancel={hasPermission(user, "pkl.presensi.batal")}
        onChanged={() => setRefreshKey((k) => k + 1)}
      />

      <Modal
        open={!!pesertaModal}
        onClose={() => setPesertaModal(null)}
        title={pesertaModal ? `Detail Presensi Peserta — ${pesertaModal.nama}` : "Detail Presensi Peserta"}
        subtitle={pesertaModal ? `${pesertaModal.nomorId} · ${pesertaModal.bidang}` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPesertaModal(null)}>
              Tutup
            </Button>
            <Button variant="soft" icon="history" onClick={() => setRincian((v) => !v)}>
              {rincian ? "Sembunyikan Rincian" : "Rincian Aktivitas"}
            </Button>
            <Button
              icon="table"
              onClick={() => {
                if (pesertaModal) {
                  const next = { ...applied, nama: pesertaModal.nama };
                  setF(next);
                  setApplied(next);
                  setTab("detail");
                  setPesertaModal(null);
                }
              }}
            >
              Lihat Matriks Harian
            </Button>
          </>
        }
      >
        {pesertaModal ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ["Hari Kerja", pesertaModal.hariKerja],
                ["Hadir", pesertaModal.hadir],
                ["Terlambat", pesertaModal.terlambat],
                ["Tidak Terlambat", pesertaModal.tidakTerlambat],
                ["Izin", pesertaModal.izin],
                ["Tidak Masuk", pesertaModal.tidakMasuk],
                ["Alpha", pesertaModal.alpha],
                ["Kehadiran", `${pesertaModal.persentase}%`],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-lg bg-slate-50 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wide text-slate-400">{label}</p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-800">{value}</p>
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-slate-200 px-3 py-2 text-[11px] text-slate-600">
              <p>
                <strong>Sekolah/Universitas:</strong> {pesertaModal.sekolah}
              </p>
              <p>
                <strong>Jurusan/Prodi:</strong> {pesertaModal.jurusan || "-"}
              </p>
              <p>
                <strong>Status peserta:</strong> {pesertaModal.statusPeserta}
              </p>
            </div>
            {rincian ? (
              <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 bg-slate-50 text-[9px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-1.5 font-semibold">Tanggal</th>
                      <th className="px-3 py-1.5 font-semibold">Kode</th>
                      <th className="px-3 py-1.5 font-semibold">Masuk</th>
                      <th className="px-3 py-1.5 font-semibold">Pulang</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tanggalList
                      .map((t) => ({ t, cell: detailRows.find((d) => d.pesertaId === pesertaModal.pesertaId)?.sel?.[t.tanggal] }))
                      .filter((row) => row.cell?.kode)
                      .map(({ t, cell }) => (
                        <tr key={t.tanggal} className="border-t border-slate-100">
                          <td className="px-3 py-1">{formatTanggal(t.tanggal)}</td>
                          <td className="px-3 py-1">
                            <span className={cn("rounded px-1.5 py-0.5 text-[9px] font-bold", KODE_STYLE[cell!.kode])}>
                              {cell!.kode}
                            </span>
                            <span className="ml-1.5 text-[9px] text-slate-500">{KODE_LABEL[cell!.kode]}</span>
                          </td>
                          <td className="px-3 py-1 font-mono">{cell!.masuk ?? "-"}</td>
                          <td className="px-3 py-1 font-mono">{cell!.pulang ?? "-"}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">
                Gunakan tombol “Lihat Matriks Harian” untuk melihat rincian per tanggal, lalu klik sel
                untuk membuka foto dan GPS presensi.
              </p>
            )}
          </div>
        ) : null}
      </Modal>

      {toast ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </div>
  );
}
