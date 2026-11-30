"use client";

import { useCallback, useEffect, useState } from "react";
import { Avatar, Icon } from "@/components/icons";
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
  cn,
} from "@/components/ui";
import { apiGet, useClientToday } from "@/lib/client";
import { formatTanggal, BULAN } from "@/lib/time";

type Row = {
  pesertaId: string;
  nama: string;
  nomorId: string;
  bidang: string;
  statusPeserta: string;
  hariKerja: number;
  hariPresensi: number;
  hariIsi: number;
  totalKegiatan: number;
  belum: number;
  statusJurnal: "SUDAH" | "BELUM";
};

type JurnalResponse = {
  bulan: number;
  tahun: number;
  dari: string;
  sampai: string;
  ringkasan: {
    hariKerja: number;
    hariPresensi: number;
    hariIsiJurnal: number;
    totalKegiatan: number;
    hariBelumIsiJurnal: number;
  };
  rows: Row[];
  rekap: Array<{
    bidang: string;
    peserta: number;
    hariKerja: number;
    hariPresensi: number;
    hariIsi: number;
    totalKegiatan: number;
    belum: number;
  }>;
  bidangList: Array<{ id: string; nama: string }>;
};

type DetailResponse = {
  peserta: { nama: string; nomor_id: string; bidang: string };
  bulan: number;
  tahun: number;
  ringkasan: {
    hariKerja: number;
    hariPresensi: number;
    hariIsiJurnal: number;
    totalKegiatan: number;
    hariBelumIsi: number;
  };
  days: Array<{
    tanggal: string;
    adaPresensi: boolean;
    kegiatan: Array<{
      id: string;
      jamMulai: string | null;
      jamSelesai: string | null;
      uraian: string;
      output: string | null;
      foto: string | null;
      feedback: string | null;
      feedbackBy: string | null;
    }>;
  }>;
};

export default function JurnalHarianPage() {
  const today = useClientToday();
  const [tab, setTab] = useState<"detail" | "rekap">("detail");
  const [bulan, setBulan] = useState(0);
  const [tahun, setTahun] = useState(0);
  const [status, setStatus] = useState("");
  const [nama, setNama] = useState("");
  const [nomorId, setNomorId] = useState("");
  const [bidang, setBidang] = useState("");
  const [q, setQ] = useState("");
  const [data, setData] = useState<JurnalResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<DetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    if (!today || bulan) return;
    const d = new Date(`${today}T12:00:00Z`);
    setBulan(d.getUTCMonth() + 1);
    setTahun(d.getUTCFullYear());
  }, [today, bulan]);

  const load = useCallback(async () => {
    if (!bulan || !tahun) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        bulan: String(bulan),
        tahun: String(tahun),
        status,
        nama,
        nomorId,
        bidang,
        q,
        tab,
      });
      setData(await apiGet<JurnalResponse>(`/api/jurnal?${params.toString()}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat jurnal harian.");
    } finally {
      setLoading(false);
    }
  }, [bulan, tahun, status, nama, nomorId, bidang, q, tab]);

  useEffect(() => {
    if (!bulan || !tahun) return;
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load, bulan, tahun]);

  useEffect(() => {
    if (!detailId) {
      setDetail(null);
      return;
    }
    setDetailLoading(true);
    apiGet<DetailResponse>(`/api/jurnal/${detailId}?bulan=${bulan}&tahun=${tahun}`)
      .then(setDetail)
      .catch(() => setDetail(null))
      .finally(() => setDetailLoading(false));
  }, [detailId, bulan, tahun]);

  return (
    <div className="space-y-5">
      <PageHeader
        icon="book"
        title="Jurnal Harian"
        description="Monitoring keterisian logbook kegiatan peserta. Jurnal hanya dapat diisi pada hari yang memiliki Presensi Masuk; hari libur tidak dihitung Belum Diisi."
      />

      <Alert tone="info">
        Halaman ini tidak mengubah data presensi. Status <strong>Belum Mengisi</strong> dihitung dari
        hari kerja yang sudah memiliki Presensi Masuk tetapi belum memiliki jurnal.
      </Alert>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Hari Kerja" value={data?.ringkasan.hariKerja ?? 0} icon="calendar" tone="slate" />
        <StatCard label="Hari Presensi" value={data?.ringkasan.hariPresensi ?? 0} icon="check" tone="teal" />
        <StatCard label="Hari Isi Jurnal" value={data?.ringkasan.hariIsiJurnal ?? 0} icon="book" tone="emerald" />
        <StatCard label="Total Kegiatan" value={data?.ringkasan.totalKegiatan ?? 0} icon="chart" tone="blue" />
        <StatCard
          label="Hari Belum Isi Jurnal"
          value={data?.ringkasan.hariBelumIsiJurnal ?? 0}
          icon="warning"
          tone="amber"
          small
        />
      </div>

      <Card>
        <Tabs
          items={[
            { key: "detail", label: "Data Detail Jurnal Harian" },
            { key: "rekap", label: "Rekap Jurnal" },
          ]}
          active={tab}
          onChange={(k) => setTab(k as "detail" | "rekap")}
        />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Bulan">
            <Select value={bulan || 1} onChange={(e) => setBulan(Number(e.target.value))}>
              {BULAN.map((b, i) => (
                <option key={b} value={i + 1}>
                  {b}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tahun">
            <Select value={tahun || 2026} onChange={(e) => setTahun(Number(e.target.value))}>
              {[2024, 2025, 2026, 2027, 2028].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status pengisian">
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Semua</option>
              <option value="SUDAH">Sudah</option>
              <option value="BELUM">Belum</option>
            </Select>
          </Field>
          <Field label="Bidang">
            <Select value={bidang} onChange={(e) => setBidang(e.target.value)}>
              <option value="">Semua bidang</option>
              {data?.bidangList.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nama}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Nama peserta">
            <TextInput value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Cari nama…" />
          </Field>
          <Field label="ID PKL/Magang">
            <TextInput value={nomorId} onChange={(e) => setNomorId(e.target.value)} placeholder="PKL-2026-…" />
          </Field>
          <Field label="Pencarian">
            <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nama atau ID" />
          </Field>
        </div>
        <p className="mt-3 text-[11px] text-slate-500">
          Periode aktif: {formatTanggal(data?.dari ?? `${tahun}-01-01`)} —{" "}
          {formatTanggal(data?.sampai ?? `${tahun}-12-31`)}
        </p>
      </Card>

      {error ? <Alert tone="danger">{error}</Alert> : null}

      {tab === "detail" ? (
        <Card padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3 font-semibold">No</th>
                  <th className="px-4 py-3 font-semibold">Nama Peserta</th>
                  <th className="px-4 py-3 font-semibold">ID</th>
                  <th className="px-4 py-3 font-semibold">Bidang</th>
                  <th className="px-4 py-3 text-center font-semibold">Hari Kerja</th>
                  <th className="px-4 py-3 text-center font-semibold">Hari Presensi</th>
                  <th className="px-4 py-3 text-center font-semibold">Hari Isi</th>
                  <th className="px-4 py-3 text-center font-semibold">Kegiatan</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {loading && !data ? (
                  <tr>
                    <td colSpan={9}>
                      <Spinner />
                    </td>
                  </tr>
                ) : data?.rows.length ? (
                  data.rows.map((r, idx) => (
                    <tr
                      key={r.pesertaId}
                      onClick={() => setDetailId(r.pesertaId)}
                      className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-emerald-50/40"
                    >
                      <td className="px-4 py-3 text-xs tabular-nums text-slate-500">{idx + 1}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={r.nama} size={32} />
                          <span className="text-[13px] font-semibold text-slate-800">{r.nama}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[10px] font-semibold text-slate-600">
                          {r.nomorId}
                        </span>
                      </td>
                      <td className="max-w-[220px] px-4 py-3">
                        <p className="truncate text-xs text-slate-600">{r.bidang}</p>
                      </td>
                      <td className="px-4 py-3 text-center text-xs tabular-nums">{r.hariKerja}</td>
                      <td className="px-4 py-3 text-center text-xs tabular-nums">{r.hariPresensi}</td>
                      <td className="px-4 py-3 text-center text-xs tabular-nums">{r.hariIsi}</td>
                      <td className="px-4 py-3 text-center text-xs tabular-nums">{r.totalKegiatan}</td>
                      <td className="px-4 py-3">
                        <Badge tone={r.statusJurnal === "BELUM" ? "orange" : "green"}>
                          {r.statusJurnal === "BELUM" ? "Belum Mengisi" : "Sudah Mengisi"}
                        </Badge>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={9}>
                      <EmptyState
                        title="Belum ada data jurnal"
                        description="Tidak ada peserta yang cocok dengan filter pada bulan ini."
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3 font-semibold">Bidang</th>
                  <th className="px-4 py-3 text-center font-semibold">Peserta</th>
                  <th className="px-4 py-3 text-center font-semibold">Hari Kerja</th>
                  <th className="px-4 py-3 text-center font-semibold">Hari Presensi</th>
                  <th className="px-4 py-3 text-center font-semibold">Hari Isi Jurnal</th>
                  <th className="px-4 py-3 text-center font-semibold">Total Kegiatan</th>
                  <th className="px-4 py-3 text-center font-semibold">Belum Isi</th>
                </tr>
              </thead>
              <tbody>
                {data?.rekap.length ? (
                  data.rekap.map((r) => (
                    <tr key={r.bidang} className="border-b border-slate-100 last:border-0">
                      <td className="px-4 py-3 text-xs font-semibold text-slate-700">{r.bidang}</td>
                      <td className="px-4 py-3 text-center text-xs">{r.peserta}</td>
                      <td className="px-4 py-3 text-center text-xs">{r.hariKerja}</td>
                      <td className="px-4 py-3 text-center text-xs">{r.hariPresensi}</td>
                      <td className="px-4 py-3 text-center text-xs">{r.hariIsi}</td>
                      <td className="px-4 py-3 text-center text-xs">{r.totalKegiatan}</td>
                      <td className="px-4 py-3 text-center">
                        <Badge tone={r.belum > 0 ? "orange" : "green"}>{r.belum}</Badge>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState title="Belum ada rekap" description="Data rekap akan tampil setelah jurnal diisi peserta." />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={!!detailId}
        onClose={() => setDetailId(null)}
        size="xl"
        title={detail ? `Detail Jurnal — ${detail.peserta.nama}` : "Detail Jurnal"}
        subtitle={detail ? `${detail.peserta.nomor_id} · ${detail.peserta.bidang}` : undefined}
        footer={
          <Button variant="secondary" onClick={() => setDetailId(null)}>
            Tutup
          </Button>
        }
      >
        {detailLoading ? (
          <Spinner label="Memuat jurnal peserta…" />
        ) : detail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {[
                ["Hari Kerja", detail.ringkasan.hariKerja],
                ["Hari Presensi", detail.ringkasan.hariPresensi],
                ["Hari Isi Jurnal", detail.ringkasan.hariIsiJurnal],
                ["Total Kegiatan", detail.ringkasan.totalKegiatan],
                ["Belum Isi", detail.ringkasan.hariBelumIsi],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-lg bg-slate-50 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wide text-slate-400">{label}</p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-800">{value}</p>
                </div>
              ))}
            </div>

            <div className="max-h-[55vh] space-y-2 overflow-y-auto pr-1">
              {detail.days.map((d) => (
                <div
                  key={d.tanggal}
                  className={cn(
                    "rounded-xl border px-3 py-2.5",
                    d.kegiatan.length
                      ? "border-emerald-200 bg-emerald-50/40"
                      : d.adaPresensi
                        ? "border-orange-200 bg-orange-50/40"
                        : "border-slate-200 bg-white",
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <p className="text-xs font-semibold text-slate-800">{formatTanggal(d.tanggal, true)}</p>
                    <div className="flex items-center gap-1.5">
                      {d.adaPresensi ? (
                        <Badge tone="green">Ada Presensi Masuk</Badge>
                      ) : (
                        <Badge tone="slate">Tanpa Presensi</Badge>
                      )}
                      {d.kegiatan.length ? (
                        <Badge tone="blue">{d.kegiatan.length} kegiatan</Badge>
                      ) : d.adaPresensi ? (
                        <Badge tone="orange">Belum Mengisi</Badge>
                      ) : null}
                    </div>
                  </div>
                  {d.kegiatan.length ? (
                    <ul className="mt-2 space-y-2">
                      {d.kegiatan.map((k) => (
                        <li key={k.id} className="rounded-lg bg-white p-2.5 ring-1 ring-slate-200">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                              <Icon name="clock" size={12} />
                              {k.jamMulai ?? "—"}–{k.jamSelesai ?? "—"} WIB
                            </span>
                            {k.foto ? (
                              <a
                                href={k.foto}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10px] font-semibold text-emerald-700 hover:underline"
                              >
                                Foto pendukung
                              </a>
                            ) : null}
                          </div>
                          <p className="mt-1 text-xs text-slate-700">{k.uraian}</p>
                          {k.output ? (
                            <p className="mt-0.5 text-[10px] text-slate-500">Output: {k.output}</p>
                          ) : null}
                          {k.feedback ? (
                            <div className="mt-1.5 rounded-md bg-sky-50 px-2 py-1.5 text-[10px] text-sky-800">
                              <span className="font-semibold">Feedback {k.feedbackBy ?? "pembimbing"}:</span>{" "}
                              {k.feedback}
                            </div>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      {d.adaPresensi
                        ? "Belum ada kegiatan yang dicatat."
                        : "Tidak ada presensi masuk pada tanggal ini, jurnal tidak dapat diisi."}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <Alert tone="danger">Detail jurnal tidak dapat dimuat.</Alert>
        )}
      </Modal>
    </div>
  );
}
