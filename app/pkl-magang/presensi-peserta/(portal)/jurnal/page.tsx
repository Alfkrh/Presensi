"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { Alert, Badge, Button, Field, Modal, Select, TextArea, TextInput, Toast, cn } from "@/components/ui";
import { apiGet, apiSend, useClientToday, useServerClock, useToast } from "@/lib/client";
import { downloadCsv, downloadXlsx } from "@/lib/export";
import { fileToCompressedDataUrl } from "@/lib/image";
import { BULAN, formatTanggal } from "@/lib/time";

type Kegiatan = {
  id: string;
  jamMulai: string | null;
  jamSelesai: string | null;
  uraian: string;
  output: string | null;
  foto: string | null;
  feedback: string | null;
  feedbackBy: string | null;
};

type JurnalData = {
  peserta: { nama: string; nomor_id: string; mulai: string; selesai: string };
  bulan: number;
  tahun: number;
  periodeAktif: string;
  hariIni: {
    tanggal: string;
    label: string;
    modeKerja: string;
    libur: boolean;
    bisaIsi: boolean;
    alasanTidakBisa: string | null;
  };
  ringkasan: {
    hariKerja: number;
    hariIsiJurnal: number;
    totalKegiatan: number;
    hariBelumIsi: number;
    hariPresensi: number;
  };
  kegiatanHariIni: Kegiatan[];
  rentangIsi: { dari: string; sampai: string; keterangan: string };
  tanggalBisaIsi: string[];
  riwayat: Array<{ tanggal: string; kegiatan: Kegiatan[] }>;
};

export default function PortalJurnalPage() {
  const { toast, showToast } = useToast();
  const clock = useServerClock();
  const today = useClientToday();
  const [bulan, setBulan] = useState(0);
  const [tahun, setTahun] = useState(0);

  useEffect(() => {
    if (!today || bulan) return;
    const d = new Date(`${today}T12:00:00Z`);
    setBulan(d.getUTCMonth() + 1);
    setTahun(d.getUTCFullYear());
  }, [today, bulan]);
  const [data, setData] = useState<JurnalData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [filterTanggal, setFilterTanggal] = useState("");
  const [exportOpen, setExportOpen] = useState(false);

  const [tanggal, setTanggal] = useState("");
  const [jamMulai, setJamMulai] = useState("08:00");
  const [jamSelesai, setJamSelesai] = useState("12:00");
  const [uraian, setUraian] = useState("");
  const [output, setOutput] = useState("");
  const [foto, setFoto] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!bulan || !tahun) return;
    setLoading(true);
    try {
      const res = await apiGet<JurnalData>(`/api/portal/jurnal?bulan=${bulan}&tahun=${tahun}`);
      setData(res);
      setError(null);
      if (res.hariIni.bisaIsi) setTanggal(res.hariIni.tanggal);
      else if (res.tanggalBisaIsi[0]) setTanggal(res.tanggalBisaIsi[0]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat jurnal.");
    } finally {
      setLoading(false);
    }
  }, [bulan, tahun]);

  useEffect(() => {
    if (!bulan || !tahun) return;
    load();
  }, [load, bulan, tahun]);

  const riwayat = useMemo(() => {
    if (!data) return [];
    if (!filterTanggal) return data.riwayat;
    return data.riwayat.filter((r) => r.tanggal === filterTanggal);
  }, [data, filterTanggal]);

  const flat = riwayat.flatMap((r) =>
    r.kegiatan.map((k) => ({
      tanggal: r.tanggal,
      jam: `${k.jamMulai ?? "-"}–${k.jamSelesai ?? "-"}`,
      uraian: k.uraian,
      output: k.output ?? "",
      feedback: k.feedback ?? "",
    })),
  );

  const exportRiwayat = async (kind: "xlsx" | "csv") => {
    setExportOpen(false);
    if (!flat.length) {
      showToast("Belum ada kegiatan untuk diekspor.", "error");
      return;
    }
    const columns = [
      { key: "tanggal", label: "Tanggal" },
      { key: "jam", label: "Jam" },
      { key: "uraian", label: "Uraian Kegiatan" },
      { key: "output", label: "Output" },
      { key: "feedback", label: "Feedback Pembimbing" },
    ];
    try {
      if (kind === "xlsx") await downloadXlsx(`Jurnal-${bulan}-${tahun}.xlsx`, "Jurnal", columns, flat);
      else downloadCsv(`Jurnal-${bulan}-${tahun}.csv`, columns, flat);
      showToast(`Ekspor ${kind.toUpperCase()} berhasil.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal mengekspor.", "error");
    }
  };

  const submitKegiatan = async () => {
    setFormError(null);
    if (!uraian.trim()) return setFormError("Uraian kegiatan wajib diisi.");
    setSaving(true);
    try {
      await apiSend("/api/portal/jurnal", "POST", {
        tanggal,
        jam_mulai: jamMulai,
        jam_selesai: jamSelesai,
        uraian: uraian.trim(),
        output: output.trim(),
        foto,
      });
      showToast("Kegiatan jurnal tersimpan.");
      setAddOpen(false);
      setUraian("");
      setOutput("");
      setFoto(null);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan kegiatan.");
    } finally {
      setSaving(false);
    }
  };

  const modeLabel =
    data?.hariIni.modeKerja === "WFH"
      ? "WFH — Kerja dari Rumah"
      : data?.hariIni.modeKerja === "WFO"
        ? "WFO — Kerja di Kantor"
        : "Hari Nonaktif";

  return (
    <div className="pb-6">
      <header className="bg-gradient-to-b from-emerald-700 to-emerald-600 px-5 pb-5 pt-6 text-white">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-100">
          G-Apps Bapperida
        </p>
        <h1 className="mt-0.5 text-xl font-bold">Jurnal Harian</h1>
        <p className="mt-0.5 text-[11px] text-emerald-100">
          {data?.peserta.nama ?? ""} · {data?.peserta.nomor_id ?? ""}
        </p>
      </header>

      <main className="space-y-3 px-4 pt-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Tanggal Aktif
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                {data?.hariIni.label ?? "—"} — {clock.jamWib} WIB
              </p>
            </div>
            <Badge tone={data?.hariIni.modeKerja === "WFH" ? "blue" : data?.hariIni.modeKerja === "WFO" ? "green" : "slate"}>
              {modeLabel}
            </Badge>
          </div>
          <p className="mt-2 text-[10px] text-slate-500 dark:text-slate-400">
            Periode aktif: {data?.periodeAktif ?? "—"}
          </p>
        </section>

        <div className="grid grid-cols-2 gap-2">
          {[
            { label: "Kegiatan Hari Ini", value: data?.kegiatanHariIni.length ?? 0, tone: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300" },
            { label: "Hari Isi Jurnal", value: data?.ringkasan.hariIsiJurnal ?? 0, tone: "bg-sky-50 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300" },
            { label: "Total Kegiatan", value: data?.ringkasan.totalKegiatan ?? 0, tone: "bg-violet-50 text-violet-800 dark:bg-violet-950/50 dark:text-violet-300" },
            { label: "Hari Belum Isi", value: data?.ringkasan.hariBelumIsi ?? 0, tone: "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300" },
          ].map((s) => (
            <div key={s.label} className={cn("rounded-xl px-3 py-2.5", s.tone)}>
              <p className="text-[10px] font-medium">{s.label}</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums">{s.value}</p>
            </div>
          ))}
        </div>

        {error ? <Alert tone="danger">{error}</Alert> : null}

        {data && !data.hariIni.bisaIsi ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[11px] leading-relaxed text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <p className="font-semibold">Belum bisa mengisi jurnal hari ini</p>
            <p className="mt-0.5">{data.hariIni.alasanTidakBisa}</p>
            <p className="mt-1">
              Rentang tanggal yang masih bisa diisi:{" "}
              <strong>{formatTanggal(data.rentangIsi.dari)}</strong> s.d.{" "}
              <strong>{formatTanggal(data.rentangIsi.sampai)}</strong>.
            </p>
          </div>
        ) : null}

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Kegiatan Hari Ini</p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                Isi kegiatan yang Anda kerjakan beserta output-nya.
              </p>
            </div>
            <button
              type="button"
              disabled={!data?.hariIni.bisaIsi}
              onClick={() => setAddOpen(true)}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
            >
              <Icon name="plus" size={13} /> Tambah Kegiatan
            </button>
          </div>

          {data?.kegiatanHariIni.length ? (
            <ul className="mt-3 space-y-2">
              {data.kegiatanHariIni.map((k) => (
                <li key={k.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <Icon name="clock" size={11} />
                      {k.jamMulai ?? "—"}–{k.jamSelesai ?? "—"} WIB
                    </span>
                    {k.foto ? (
                      <a href={k.foto} target="_blank" rel="noopener noreferrer" className="text-[10px] font-semibold text-sky-700 dark:text-sky-400">
                        Foto
                      </a>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-slate-700 dark:text-slate-200">{k.uraian}</p>
                  {k.output ? (
                    <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">Output: {k.output}</p>
                  ) : null}
                  {k.feedback ? (
                    <p className="mt-1 rounded-md bg-sky-50 px-2 py-1 text-[10px] text-sky-800 dark:bg-sky-950/50 dark:text-sky-300">
                      Feedback {k.feedbackBy ?? "pembimbing"}: {k.feedback}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-3 rounded-xl border border-dashed border-slate-200 py-6 text-center dark:border-slate-700">
              <Icon name="book" size={22} className="mx-auto text-slate-300" />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Belum ada kegiatan yang dicatat hari ini.
              </p>
            </div>
          )}
          <p className="mt-2 text-[9px] text-slate-400">{data?.rentangIsi.keterangan}</p>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Riwayat Jurnal</p>
            <div className="relative">
              <button
                type="button"
                onClick={() => setExportOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-slate-300 px-2.5 py-1 text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                <Icon name="download" size={12} /> Export
              </button>
              {exportOpen ? (
                <div className="absolute right-0 z-20 mt-1 w-36 rounded-lg border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                  <button type="button" onClick={() => exportRiwayat("xlsx")} className="w-full rounded px-2 py-1.5 text-left text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800">
                    Excel (.xlsx)
                  </button>
                  <button type="button" onClick={() => exportRiwayat("csv")} className="w-full rounded px-2 py-1.5 text-left text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800">
                    CSV (.csv)
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <Field label="Bulan">
              <Select value={bulan || 1} onChange={(e) => setBulan(Number(e.target.value))} className="py-1.5 text-xs">
                {BULAN.map((b, i) => (
                  <option key={b} value={i + 1}>
                    {b}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tahun">
              <Select value={tahun || 2026} onChange={(e) => setTahun(Number(e.target.value))} className="py-1.5 text-xs">
                {[2024, 2025, 2026, 2027].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Pilih tanggal" className="col-span-2">
              <TextInput
                type="date"
                value={filterTanggal}
                onChange={(e) => setFilterTanggal(e.target.value)}
                className="py-1.5 text-xs"
              />
            </Field>
          </div>

          {loading ? (
            <p className="py-6 text-center text-[11px] text-slate-400">Memuat jurnal…</p>
          ) : riwayat.length ? (
            <div className="mt-3 space-y-2">
              {riwayat.map((day) => (
                <div key={day.tanggal} className="rounded-xl border border-slate-100 p-2.5 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      {formatTanggal(day.tanggal, true)}
                    </p>
                    <Badge tone="green">{day.kegiatan.length} kegiatan</Badge>
                  </div>
                  <ul className="mt-1 space-y-1">
                    {day.kegiatan.map((k) => (
                      <li key={k.id} className="text-[10px] text-slate-600 dark:text-slate-300">
                        <span className="font-mono text-[9px] text-emerald-700 dark:text-emerald-400">
                          {k.jamMulai ?? "—"}–{k.jamSelesai ?? "—"}
                        </span>{" "}
                        {k.uraian}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 rounded-xl border border-dashed border-slate-200 py-6 text-center text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
              Belum ada riwayat jurnal pada periode/filter ini.
            </p>
          )}
        </section>
      </main>

      <button
        type="button"
        onClick={() => setAddOpen(true)}
        disabled={!data?.hariIni.bisaIsi}
        aria-label="Tambah kegiatan"
        className="fixed bottom-[92px] right-[max(1rem,calc(50%-199px))] z-30 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-900/30 disabled:opacity-50"
      >
        <Icon name="plus" size={22} />
      </button>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Tambah Kegiatan Jurnal"
        subtitle="Kegiatan hanya dapat dicatat pada tanggal dengan Presensi Masuk"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button onClick={submitKegiatan} disabled={saving}>
              {saving ? "Menyimpan…" : "Simpan Kegiatan"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Tanggal kegiatan" required>
            {data?.tanggalBisaIsi.length ? (
              <Select value={tanggal} onChange={(e) => setTanggal(e.target.value)}>
                {data.tanggalBisaIsi.map((t) => (
                  <option key={t} value={t}>
                    {formatTanggal(t, true)}
                  </option>
                ))}
              </Select>
            ) : (
              <TextInput type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
            )}
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Jam mulai">
              <TextInput type="time" value={jamMulai} onChange={(e) => setJamMulai(e.target.value)} />
            </Field>
            <Field label="Jam selesai">
              <TextInput type="time" value={jamSelesai} onChange={(e) => setJamSelesai(e.target.value)} />
            </Field>
          </div>
          <Field label="Uraian kegiatan" required>
            <TextArea
              value={uraian}
              onChange={(e) => setUraian(e.target.value)}
              placeholder="Contoh: Menyusun rekapitulasi data indikator pembangunan."
            />
          </Field>
          <Field label="Output / hasil kerja">
            <TextInput
              value={output}
              onChange={(e) => setOutput(e.target.value)}
              placeholder="Contoh: Rekap Excel terisi"
            />
          </Field>
          <Field label="Foto pendukung (opsional)">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
              <Icon name="camera" size={15} />
              <span>{foto ? "Foto terpilih — ketuk untuk ganti" : "Pilih foto…"}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    setFoto(await fileToCompressedDataUrl(file));
                  } catch {
                    setFormError("Gagal membaca foto.");
                  }
                }}
              />
            </label>
          </Field>
          {formError ? <Alert tone="danger">{formError}</Alert> : null}
        </div>
      </Modal>

      {toast ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </div>
  );
}
