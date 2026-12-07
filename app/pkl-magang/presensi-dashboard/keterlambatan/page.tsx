"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Pagination,
  Select,
  Spinner,
  StatCard,
  TextArea,
  TextInput,
  Toast,
  cn,
} from "@/components/ui";
import { apiGet, apiSend, useClientToday, useToast } from "@/lib/client";
import { BULAN, formatTanggal } from "@/lib/time";

type Row = {
  id: string;
  presensi_id: string;
  nama: string;
  nomor_id: string;
  bidang: string;
  tanggal: string;
  jam_masuk: string;
  menit_terlambat: number;
  status_proses: string;
  alasan_keterlambatan: string | null;
  catatan_admin: string | null;
  diproses_at: string | null;
  diproses_by: string | null;
  memiliki_izin: boolean;
  is_manual: boolean;
};

type Response = {
  data: Row[];
  total: number;
  page: number;
  perPage: number;
  ringkasan: {
    total: number;
    belumDiproses: number;
    sudahDiproses: number;
    memilikiIzin: number;
  };
  bidangList: Array<{ id: string; nama: string }>;
  acuan: string;
  canProcess: boolean;
};

const STATUS_LABEL: Record<string, string> = {
  BELUM_DIPROSES: "Terlambat (Belum Diproses)",
  DITERIMA_DENGAN_ALASAN: "Diterima dengan Alasan (Hadir)",
  DITOLAK: "Ditolak",
  DIABAIKAN: "Diabaikan",
};

const STATUS_TONE: Record<string, "amber" | "green" | "red" | "slate"> = {
  BELUM_DIPROSES: "amber",
  DITERIMA_DENGAN_ALASAN: "green",
  DITOLAK: "red",
  DIABAIKAN: "slate",
};

export default function KeterlambatanPage() {
  const { toast, showToast } = useToast();
  const today = useClientToday();
  const [tanggalInput, setTanggalInput] = useState<string | null>(null);
  // Sebelum pengguna memilih sendiri, filter tanggal mengikuti hari ini (WIB).
  const tanggal = tanggalInput ?? today ?? "";
  const [bulan, setBulan] = useState("");
  const [tahun, setTahun] = useState("");

  useEffect(() => {
    if (!today || bulan) return;
    const d = new Date(`${today}T12:00:00Z`);
    setBulan(String(d.getUTCMonth() + 1));
    setTahun(String(d.getUTCFullYear()));
  }, [today, bulan]);
  const [bidang, setBidang] = useState("");
  const [statusProses, setStatusProses] = useState("");
  const [statusIzin, setStatusIzin] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(5);
  const [data, setData] = useState<Response | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Row | null>(null);
  const [prosesStatus, setProsesStatus] = useState("DITERIMA_DENGAN_ALASAN");
  const [catatan, setCatatan] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        tanggal,
        bulan,
        tahun,
        bidang,
        statusProses,
        statusIzin,
        q,
        page: String(page),
        perPage: String(perPage),
      });
      setData(await apiGet<Response>(`/api/keterlambatan?${params.toString()}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data keterlambatan.");
    } finally {
      setLoading(false);
    }
  }, [tanggal, bulan, tahun, bidang, statusProses, statusIzin, q, page, perPage]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const proses = async () => {
    if (!selected) return;
    setSaving(true);
    setError(null);
    try {
      await apiSend(`/api/keterlambatan/${selected.id}`, "PATCH", {
        statusProses: prosesStatus,
        catatanAdmin: catatan,
      });
      showToast(
        "Status keterlambatan tersimpan. Jam check-in asli tidak diubah; keterlambatan yang diterima dicatat sebagai Hadir.",
      );
      setSelected(null);
      setCatatan("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memproses keterlambatan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        icon="clock"
        title="Kelola Keterlambatan"
        description="Tindak lanjut peserta dengan jam check-in melewati jam masuk acuan. Keterlambatan yang diterima dengan alasan dicatat sebagai Hadir."
        badge={
          <Badge tone="amber" dot>
            {data?.ringkasan.belumDiproses ?? 0} belum diproses
          </Badge>
        }
      />

      <Alert tone="info" title="Keterlambatan dihitung server">
        Keterlambatan dihitung dari <strong>CHECK_IN setelah jam masuk acuan hari itu</strong> (acuan{" "}
        {data?.acuan ?? "07:30"} WIB). Pemrosesan <strong>tidak mengubah jam check-in</strong> dan{" "}
        <strong>tidak membuat presensi baru</strong>. Status <strong>Diterima dengan alasan</strong>{" "}
        membuat presensi dihitung <strong>Hadir</strong>, bukan Terlambat.
      </Alert>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total Keterlambatan" value={data?.ringkasan.total ?? 0} icon="clock" tone="slate" />
        <StatCard
          label="Terlambat"
          hint="Belum diproses"
          value={data?.ringkasan.belumDiproses ?? 0}
          icon="warning"
          tone="amber"
        />
        <StatCard
          label="Tidak Terlambat"
          hint="Sudah diproses"
          value={data?.ringkasan.sudahDiproses ?? 0}
          icon="check"
          tone="emerald"
        />
        <StatCard label="Memiliki Izin" value={data?.ringkasan.memilikiIzin ?? 0} icon="mail" tone="violet" />
      </div>

      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Tanggal">
            <TextInput
              type="date"
              value={tanggal}
              onChange={(e) => {
                const value = e.target.value;
                setTanggalInput(value);
                if (value) {
                  const d = new Date(`${value}T12:00:00Z`);
                  setBulan(String(d.getUTCMonth() + 1));
                  setTahun(String(d.getUTCFullYear()));
                }
                setPage(1);
              }}
            />
          </Field>
          <Field label="Bulan">
            <Select
              value={bulan || "1"}
              onChange={(e) => {
                setBulan(e.target.value);
                setTanggalInput("");
                setPage(1);
              }}
            >
              {BULAN.map((b, i) => (
                <option key={b} value={i + 1}>
                  {b}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tahun">
            <Select
              value={tahun || "2026"}
              onChange={(e) => {
                setTahun(e.target.value);
                setTanggalInput("");
                setPage(1);
              }}
            >
              {[2024, 2025, 2026, 2027, 2028].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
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
          <Field label="Status proses">
            <Select value={statusProses} onChange={(e) => setStatusProses(e.target.value)}>
              <option value="">Semua status</option>
              <option value="BELUM_DIPROSES">Terlambat (belum diproses)</option>
              <option value="DITERIMA_DENGAN_ALASAN">Diterima dengan alasan</option>
              <option value="DITOLAK">Ditolak</option>
              <option value="DIABAIKAN">Diabaikan</option>
            </Select>
          </Field>
          <Field label="Status izin">
            <Select value={statusIzin} onChange={(e) => setStatusIzin(e.target.value)}>
              <option value="">Semua</option>
              <option value="ADA">Memiliki izin datang terlambat</option>
              <option value="TIDAK">Tanpa izin</option>
            </Select>
          </Field>
          <Field label="Cari nama / ID" className="sm:col-span-2">
            <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nama atau nomor ID peserta" />
          </Field>
        </div>
      </Card>

      {error ? <Alert tone="danger">{error}</Alert> : null}

      <Card padded={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3 font-semibold">No</th>
                <th className="px-4 py-3 font-semibold">Nama</th>
                <th className="px-4 py-3 font-semibold">ID</th>
                <th className="px-4 py-3 font-semibold">Bidang</th>
                <th className="px-4 py-3 font-semibold">Tanggal</th>
                <th className="px-4 py-3 font-semibold">Jam Presensi Masuk</th>
                <th className="px-4 py-3 font-semibold">Status Keterlambatan</th>
                <th className="px-4 py-3 font-semibold">Status Izin</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan={8}>
                    <Spinner />
                  </td>
                </tr>
              ) : data?.data.length ? (
                data.data.map((r, idx) => (
                  <tr
                    key={r.id}
                    onClick={() => {
                      setSelected(r);
                      setProsesStatus(r.status_proses === "BELUM_DIPROSES" ? "DITERIMA_DENGAN_ALASAN" : r.status_proses);
                      setCatatan(r.catatan_admin ?? "");
                    }}
                    className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-emerald-50/40"
                  >
                    <td className="px-4 py-3 text-xs tabular-nums text-slate-500">
                      {(data.page - 1) * data.perPage + idx + 1}
                    </td>
                    <td className="px-4 py-3 text-[13px] font-semibold text-slate-800">{r.nama}</td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                        {r.nomor_id}
                      </span>
                    </td>
                    <td className="max-w-[190px] px-4 py-3">
                      <p className="truncate text-xs text-slate-600">{r.bidang}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{formatTanggal(r.tanggal)}</td>
                    <td className="px-4 py-3">
                      <p className="font-mono text-sm font-bold text-slate-800">{r.jam_masuk}</p>
                      <p className="text-[10px] text-slate-500">Acuan {data.acuan} WIB</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <Badge tone={STATUS_TONE[r.status_proses] ?? "slate"}>
                          {STATUS_LABEL[r.status_proses] ?? r.status_proses}
                        </Badge>
                        <span className="text-[10px] font-semibold text-amber-700">
                          +{r.menit_terlambat} menit
                        </span>
                        {r.is_manual ? <Badge tone="slate">Presensi Manual</Badge> : null}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={r.memiliki_izin ? "violet" : "slate"}>
                        {r.memiliki_izin ? "Memiliki Izin" : "Tanpa Izin"}
                      </Badge>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      icon="clock"
                      title="Tidak ada keterlambatan"
                      description="Tidak ada peserta terlambat pada filter yang dipilih."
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

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title="Detail Keterlambatan"
        subtitle={selected ? `${selected.nama} · ${selected.nomor_id}` : undefined}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelected(null)}>
              Tutup
            </Button>
            {data?.canProcess ? (
              <Button icon="check" onClick={proses} disabled={saving}>
                {saving ? "Menyimpan…" : "Proses"}
              </Button>
            ) : null}
          </>
        }
      >
        {selected ? (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                ["Tanggal presensi", formatTanggal(selected.tanggal)],
                ["Jam presensi masuk (asli)", `${selected.jam_masuk} WIB`],
                ["Menit terlambat", `+${selected.menit_terlambat} menit`],
                ["Bidang", selected.bidang],
                ["Status saat ini", STATUS_LABEL[selected.status_proses] ?? selected.status_proses],
                ["Status izin", selected.memiliki_izin ? "Memiliki izin" : "Tanpa izin"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-slate-50 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wide text-slate-400">{label}</p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-800">{value}</p>
                </div>
              ))}
            </div>

            <Alert tone="info">
              Jam presensi masuk asli tidak dapat diubah dari halaman ini. Keterlambatan berstatus
              diterima dengan alasan dihitung Hadir pada laporan dan riwayat presensi.
            </Alert>

            {data?.canProcess ? (
              <div className="space-y-3">
                <Field label="Status proses" required>
                  <Select value={prosesStatus} onChange={(e) => setProsesStatus(e.target.value)}>
                    <option value="BELUM_DIPROSES">BELUM_DIPROSES</option>
                    <option value="DITERIMA_DENGAN_ALASAN">DITERIMA_DENGAN_ALASAN</option>
                    <option value="DITOLAK">DITOLAK</option>
                    <option value="DIABAIKAN">DIABAIKAN</option>
                  </Select>
                </Field>
                <Field label="Catatan admin" hint="Tampil pada riwayat peserta dan audit log.">
                  <TextArea
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder="Contoh: Diterima, peserta sudah memberi kabar karena ban kendaraan bocor."
                  />
                </Field>
              </div>
            ) : (
              <Alert tone="warning">Peran Anda hanya dapat melihat data keterlambatan.</Alert>
            )}

            {selected.alasan_keterlambatan || selected.catatan_admin || selected.diproses_by ? (
              <div className={cn("rounded-lg border px-3 py-2 text-[11px]", "border-slate-200 bg-white")}>
                {selected.alasan_keterlambatan ? (
                  <p>
                    <strong>Alasan peserta:</strong> {selected.alasan_keterlambatan}
                  </p>
                ) : null}
                {selected.catatan_admin ? (
                  <p>
                    <strong>Catatan admin:</strong> {selected.catatan_admin}
                  </p>
                ) : null}
                {selected.diproses_by ? (
                  <p className="mt-1 text-slate-500">
                    Diproses oleh {selected.diproses_by}
                    {selected.diproses_at ? ` · ${selected.diproses_at.slice(0, 16)}` : ""}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {toast ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </div>
  );
}
