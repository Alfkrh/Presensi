"use client";

import { useEffect, useState } from "react";
import { Avatar, Icon } from "@/components/icons";
import { PresensiDetailModal } from "@/components/PresensiDetailModal";
import { PresensiManualModal } from "@/components/PresensiManualModal";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  PageHeader,
  Pagination,
  Select,
  Spinner,
  TextInput,
  Toast,
} from "@/components/ui";
import { apiGet, useClientToday, useToast } from "@/lib/client";
import { hasPermission, useSession } from "@/lib/session";


type Row = {
  pesertaId: string;
  nama: string;
  nomorId: string;
  bidang: string;
  sekolah: string;
  statusPeserta: string;
  hadir: number;
  terlambat: number;
  pulang: number;
  izin: number;
  alpha: number;
  tidakValid: number;
  hariKerja: number;
};

type DataResponse = {
  mode: "tanggal" | "rentang";
  dari: string;
  sampai: string;
  periodeLabel: string;
  hariKerja: number;
  libur: { aktif: boolean; label: string | null };
  rows: Row[];
  total: number;
  page: number;
  perPage: number;
  bidangList: Array<{ id: string; nama: string }>;
};

export default function DataPresensiPage() {
  const { user } = useSession("admin");
  const { toast, showToast } = useToast();
  const today = useClientToday();

  const [mode, setMode] = useState<"tanggal" | "rentang">("tanggal");
  const [tanggal, setTanggal] = useState("");
  const [dari, setDari] = useState("");
  const [sampai, setSampai] = useState("");
  const [bidang, setBidang] = useState("");
  const [statusPeserta, setStatusPeserta] = useState("");
  const [statusHadir, setStatusHadir] = useState("");
  const [nama, setNama] = useState("");
  const [nomorId, setNomorId] = useState("");
  const [sekolah, setSekolah] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(5);

  const [data, setData] = useState<DataResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ pesertaId: string; tanggal: string } | null>(null);
  const [manualOpen, setManualOpen] = useState(false);

  useEffect(() => {
    if (!today || tanggal) return;
    setTanggal(today);
    setDari(`${today.slice(0, 7)}-01`);
    setSampai(today);
  }, [today, tanggal]);

  const load = async () => {
    if (!tanggal || !dari || !sampai) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        mode,
        tanggal,
        dari,
        sampai,
        bidang,
        statusPeserta,
        statusHadir,
        nama,
        nomorId,
        sekolah,
        q,
        page: String(page),
        perPage: String(perPage),
      });
      const res = await apiGet<DataResponse>(`/api/presensi/data?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data presensi.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!tanggal || !dari || !sampai) return;
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, tanggal, dari, sampai, bidang, statusPeserta, statusHadir, nama, nomorId, sekolah, q, page, perPage]);

  const reset = () => {
    setBidang("");
    setStatusPeserta("");
    setStatusHadir("");
    setNama("");
    setNomorId("");
    setSekolah("");
    setQ("");
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        icon="table"
        title="Data Presensi"
        description="Pantau presensi harian atau rekap rentang tanggal per peserta, lengkap dengan rincian foto, GPS, dan log kronologis."
        actions={
          hasPermission(user, "pkl.presensi.manual") ? (
            <Button icon="plus" onClick={() => setManualOpen(true)}>
              Presensi Manual
            </Button>
          ) : undefined
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <p className="mb-1 text-[11px] font-semibold text-slate-600">Mode Tanggal</p>
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              {[
                { key: "tanggal", label: "Tanggal" },
                { key: "rentang", label: "Rentang" },
              ].map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => {
                    setMode(m.key as "tanggal" | "rentang");
                    setPage(1);
                  }}
                  className={
                    mode === m.key
                      ? "rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 shadow-sm"
                      : "rounded-md px-3 py-1.5 text-xs font-semibold text-slate-500"
                  }
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
          {mode === "tanggal" ? (
            <Field label="Tanggal" className="w-full sm:w-44">
              <TextInput
                type="date"
                value={tanggal}
                onChange={(e) => {
                  setTanggal(e.target.value);
                  setPage(1);
                }}
              />
            </Field>
          ) : (
            <>
              <Field label="Dari tanggal" className="w-full sm:w-44">
                <TextInput
                  type="date"
                  value={dari}
                  onChange={(e) => {
                    setDari(e.target.value);
                    setPage(1);
                  }}
                />
              </Field>
              <Field label="Sampai tanggal" className="w-full sm:w-44">
                <TextInput
                  type="date"
                  value={sampai}
                  onChange={(e) => {
                    setSampai(e.target.value);
                    setPage(1);
                  }}
                />
              </Field>
            </>
          )}
          <div className="ml-auto flex items-end gap-2">
            <Button variant="secondary" icon="refresh" onClick={load}>
              Terapkan
            </Button>
            <Button variant="ghost" onClick={reset}>
              Reset
            </Button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <Field label="Bidang">
            <Select
              value={bidang}
              onChange={(e) => {
                setBidang(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua bidang</option>
              {data?.bidangList.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nama}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status peserta">
            <Select
              value={statusPeserta}
              onChange={(e) => {
                setStatusPeserta(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua status</option>
              <option value="AKTIF">Aktif</option>
              <option value="SELESAI">Selesai</option>
            </Select>
          </Field>
          <Field label="Status kehadiran">
            <Select
              value={statusHadir}
              onChange={(e) => {
                setStatusHadir(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua</option>
              <option value="HADIR">Hadir</option>
              <option value="TERLAMBAT">Terlambat</option>
              <option value="IZIN">Izin</option>
              <option value="ALPHA">Alpha</option>
              <option value="PULANG">Sudah presensi pulang</option>
              <option value="BELUM">Belum presensi</option>
              <option value="TIDAK_VALID">Tidak valid</option>
            </Select>
          </Field>
          <Field label="Nama peserta">
            <TextInput
              value={nama}
              placeholder="Cari nama…"
              onChange={(e) => {
                setNama(e.target.value);
                setPage(1);
              }}
            />
          </Field>
          <Field label="Nomor ID PKL/Magang">
            <TextInput
              value={nomorId}
              placeholder="PKL-2026-…"
              onChange={(e) => {
                setNomorId(e.target.value);
                setPage(1);
              }}
            />
          </Field>
          <Field label="Sekolah / Universitas">
            <TextInput
              value={sekolah}
              placeholder="SMKN / Universitas…"
              onChange={(e) => {
                setSekolah(e.target.value);
                setPage(1);
              }}
            />
          </Field>
          <Field label="Pencarian gabungan">
            <TextInput
              value={q}
              placeholder="Nama, ID, atau sekolah"
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </Field>
        </div>
      </Card>

      <Card className="flex flex-wrap items-center gap-3 py-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
          <Icon name="calendar" size={17} />
        </span>
        <div>
          <p className="text-xs text-slate-500">Periode rekap</p>
          <p className="text-sm font-semibold text-slate-900">{data?.periodeLabel ?? "—"}</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Badge tone="blue">{data?.hariKerja ?? 0} hari kerja</Badge>
          {data?.libur.aktif ? <Badge tone="amber">{data.libur.label}</Badge> : null}
        </div>
      </Card>

      {error ? <Alert tone="danger">{error}</Alert> : null}

      <Card padded={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3 font-semibold">No</th>
                <th className="px-4 py-3 font-semibold">Nama Peserta</th>
                <th className="px-4 py-3 font-semibold">ID PKL/Magang</th>
                <th className="px-4 py-3 font-semibold">Bidang</th>
                <th className="px-4 py-3 text-center font-semibold">Hadir</th>
                <th className="px-4 py-3 text-center font-semibold">Terlambat</th>
                <th className="px-4 py-3 text-center font-semibold">Alpha</th>
                <th className="px-4 py-3 text-center font-semibold">Izin</th>
                <th className="px-4 py-3 text-center font-semibold">Presensi Pulang</th>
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
                    onClick={() => setDetail({ pesertaId: r.pesertaId, tanggal })}
                    className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-emerald-50/40"
                  >
                    <td className="px-4 py-3 text-xs tabular-nums text-slate-500">
                      {(data.page - 1) * data.perPage + idx + 1}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={r.nama} size={34} />
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-slate-800">
                            {r.nama}
                          </p>
                          <p className="truncate text-[10px] text-slate-500">{r.sekolah}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[10px] font-semibold text-slate-600">
                        {r.nomorId}
                      </span>
                    </td>
                    <td className="max-w-[200px] px-4 py-3">
                      <p className="truncate text-xs text-slate-600">{r.bidang}</p>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Badge tone={r.hadir > 0 ? "green" : "slate"}>{r.hadir}</Badge>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Badge tone={r.terlambat > 0 ? "amber" : "slate"}>{r.terlambat}</Badge>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Badge tone={r.alpha > 0 ? "red" : "slate"}>{r.alpha}</Badge>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Badge tone={r.izin > 0 ? "violet" : "slate"}>{r.izin}</Badge>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Badge tone={r.pulang > 0 ? "violet" : "slate"}>
                        {r.pulang > 0 ? `${r.pulang}×` : "Belum"}
                      </Badge>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9}>
                    <EmptyState
                      icon="table"
                      title="Tidak ada data presensi"
                      description="Tidak ada peserta yang cocok dengan filter pada periode ini. Ubah filter atau pilih tanggal lain."
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={data?.page ?? 1}
          perPage={data?.perPage ?? perPage}
          total={data?.total ?? 0}
          onPage={setPage}
          onPerPage={(n) => {
            setPerPage(n);
            setPage(1);
          }}
        />
      </Card>

      <p className="text-[11px] text-slate-500">
        Klik baris untuk membuka rincian harian peserta. Foto, koordinat, akurasi GPS, jarak ke
        kantor, dan log kronologis ditampilkan pada modal detail.
      </p>

      <PresensiDetailModal
        open={!!detail}
        onClose={() => setDetail(null)}
        pesertaId={detail?.pesertaId ?? null}
        tanggal={detail?.tanggal ?? tanggal}
        canVerify={hasPermission(user, "pkl.presensi.verify")}
        canCancel={hasPermission(user, "pkl.presensi.batal")}
        onChanged={load}
      />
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
