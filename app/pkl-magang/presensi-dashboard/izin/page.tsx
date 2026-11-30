"use client";

import { useEffect, useState } from "react";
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
  Tabs,
  TextArea,
  TextInput,
  Toast,
  cn,
} from "@/components/ui";
import { apiGet, apiSend, useToast } from "@/lib/client";
import { JENIS_IZIN, labelJenisIzin } from "@/lib/permissions";
import { hasPermission, useSession } from "@/lib/session";
import { formatTanggal, formatWaktuLengkap } from "@/lib/time";

type IzinRow = {
  id: string;
  nama: string;
  nomorId: string;
  bidang: string;
  jenis: string;
  jenisLabel: string;
  status: "PENDING" | "DISETUJUI" | "DITOLAK";
  tanggal: string;
  tanggalSelesai: string;
  durasi: number;
  waktuMulai: string | null;
  waktuSelesai: string | null;
  alasan: string;
  suratUrl: string | null;
  catatanApproval: string | null;
  metode: string;
  diubahByName: string | null;
  updatedAt: string;
};

type IzinResponse = {
  data: IzinRow[];
  total: number;
  page: number;
  perPage: number;
  jumlahPending: number;
  bidangList: Array<{ id: string; nama: string }>;
  canApprove: boolean;
};

const STATUS_TONE = {
  PENDING: "amber",
  DISETUJUI: "green",
  DITOLAK: "red",
} as const;

const STATUS_LABEL = {
  PENDING: "Pending",
  DISETUJUI: "Disetujui",
  DITOLAK: "Ditolak",
} as const;

export default function PengajuanIzinPage() {
  const { user } = useSession("admin");
  const { toast, showToast } = useToast();
  const [status, setStatus] = useState("SEMUA");
  const [jenis, setJenis] = useState("");
  const [bidang, setBidang] = useState("");
  const [tanggal, setTanggal] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(5);
  const [data, setData] = useState<IzinResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<IzinRow | null>(null);
  const [catatan, setCatatan] = useState("");
  const [aksi, setAksi] = useState<"SETUJUI" | "TOLAK" | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        status,
        jenis,
        bidang,
        tanggal,
        q,
        page: String(page),
        perPage: String(perPage),
      });
      const res = await apiGet<IzinResponse>(`/api/izin?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat pengajuan izin.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, jenis, bidang, tanggal, q, page, perPage]);

  const canApprove = hasPermission(user, "pkl.presensi.izin.approve");

  const proses = async () => {
    if (!selected || !aksi) return;
    if (aksi === "TOLAK" && catatan.trim().length < 5) {
      setError("Catatan penolakan wajib diisi minimal 5 karakter.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiSend(`/api/izin/${selected.id}`, "PATCH", {
        aksi,
        catatan: catatan.trim(),
      });
      showToast(aksi === "SETUJUI" ? "Pengajuan izin disetujui." : "Pengajuan izin ditolak.");
      setSelected(null);
      setAksi(null);
      setCatatan("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memproses pengajuan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        icon="mail"
        title="Pengajuan Izin"
        description="Antrean dan pemrosesan izin peserta PKL/Magang. Penolakan wajib disertai catatan agar terlihat oleh peserta."
        actions={
          <Badge tone="amber" dot>
            {data?.jumlahPending ?? 0} pending
          </Badge>
        }
      />

      <Card>
        <Tabs
          items={[
            { key: "SEMUA", label: "Semua" },
            { key: "PENDING", label: "Pending", count: data?.jumlahPending },
            { key: "DISETUJUI", label: "Disetujui" },
            { key: "DITOLAK", label: "Ditolak" },
          ]}
          active={status}
          onChange={(k) => {
            setStatus(k);
            setPage(1);
          }}
        />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Jenis izin">
            <Select
              value={jenis}
              onChange={(e) => {
                setJenis(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua jenis</option>
              {JENIS_IZIN.map((j) => (
                <option key={j.kode} value={j.kode}>
                  {j.label}
                </option>
              ))}
            </Select>
          </Field>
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
          <Field label="Tanggal (dalam periode izin)">
            <TextInput
              type="date"
              value={tanggal}
              onChange={(e) => {
                setTanggal(e.target.value);
                setPage(1);
              }}
            />
          </Field>
          <Field label="Cari nama atau nomor ID">
            <TextInput
              value={q}
              placeholder="Nama / ID peserta"
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </Field>
        </div>
      </Card>

      {error ? <Alert tone="danger">{error}</Alert> : null}

      <Card padded={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3 font-semibold">No</th>
                <th className="px-4 py-3 font-semibold">Nama</th>
                <th className="px-4 py-3 font-semibold">Nomor ID</th>
                <th className="px-4 py-3 font-semibold">Jenis Izin</th>
                <th className="px-4 py-3 font-semibold">Periode Izin</th>
                <th className="px-4 py-3 font-semibold">Durasi</th>
                <th className="px-4 py-3 font-semibold">Penjelasan</th>
                <th className="px-4 py-3 font-semibold">Status</th>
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
                      setAksi(null);
                      setCatatan("");
                      setError(null);
                    }}
                    className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-emerald-50/40"
                  >
                    <td className="px-4 py-3 text-xs tabular-nums text-slate-500">
                      {(data.page - 1) * data.perPage + idx + 1}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[13px] font-semibold text-slate-800">{r.nama}</p>
                      <p className="text-[10px] text-slate-500">{r.bidang}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[10px] font-semibold text-slate-600">
                        {r.nomorId}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-slate-700">{r.jenisLabel}</span>
                        <span className="font-mono text-[9px] uppercase text-slate-400">
                          {r.jenis}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatTanggal(r.tanggal)}
                      {r.tanggalSelesai !== r.tanggal ? ` — ${formatTanggal(r.tanggalSelesai)}` : ""}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="blue">{r.durasi} Hari</Badge>
                    </td>
                    <td className="max-w-[280px] px-4 py-3">
                      <p className="truncate text-xs text-slate-600">{r.alasan}</p>
                      {r.waktuMulai ? (
                        <p className="mt-0.5 text-[10px] font-medium text-slate-500">
                          {r.waktuMulai}–{r.waktuSelesai ?? "…"} WIB
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                        {r.metode === "OTOMATIS" ? (
                          <Badge tone="indigo">
                            <Icon name="robot" size={11} /> Otomatis
                          </Badge>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      icon="mail"
                      title="Tidak ada pengajuan izin"
                      description="Belum ada pengajuan yang sesuai filter. Pengajuan baru dari portal peserta akan muncul di sini."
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
        Setiap perubahan status mencatat <code className="font-mono">diubah_by_user_id</code>,{" "}
        <code className="font-mono">diubah_by_name</code>, dan waktu WIB. Izin dengan metode
        Otomatis langsung berstatus Disetujui oleh “SISTEM (Otomatis)” dan tetap tampil di halaman
        ini.
      </p>

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title="Detail Pengajuan Izin"
        subtitle={selected ? `${selected.nama} · ${selected.nomorId}` : undefined}
        size="lg"
        footer={
          selected ? (
            selected.status === "PENDING" && (canApprove || data?.canApprove) ? (
              aksi === "TOLAK" ? (
                <>
                  <Button variant="secondary" onClick={() => setAksi(null)} disabled={saving}>
                    Batal
                  </Button>
                  <Button variant="danger" onClick={proses} disabled={saving}>
                    {saving ? "Memproses…" : "Konfirmasi Penolakan"}
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="secondary" onClick={() => setSelected(null)}>
                    Tutup
                  </Button>
                  <Button
                    variant="danger"
                    icon="close"
                    onClick={() => setAksi("TOLAK")}
                    disabled={saving}
                  >
                    Tolak
                  </Button>
                  <Button icon="check" onClick={() => setAksi("SETUJUI")} disabled={saving}>
                    Setujui
                  </Button>
                </>
              )
            ) : (
              <Button variant="secondary" onClick={() => setSelected(null)}>
                Tutup
              </Button>
            )
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                ["Jenis izin", selected.jenisLabel],
                ["Kode jenis", selected.jenis],
                [
                  "Periode izin",
                  `${formatTanggal(selected.tanggal)}${
                    selected.tanggalSelesai !== selected.tanggal
                      ? ` — ${formatTanggal(selected.tanggalSelesai)}`
                      : ""
                  }`,
                ],
                ["Durasi", `${selected.durasi} Hari`],
                [
                  "Waktu",
                  selected.waktuMulai
                    ? `${selected.waktuMulai}–${selected.waktuSelesai ?? "…"} WIB`
                    : "Tidak ditentukan",
                ],
                ["Bidang", selected.bidang],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-slate-50 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wide text-slate-400">{label}</p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-800">{value}</p>
                </div>
              ))}
            </div>

            <div>
              <p className="text-[11px] font-semibold text-slate-600">Alasan / Keterangan</p>
              <p className="mt-1 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700">
                {selected.alasan}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={STATUS_TONE[selected.status]}>{STATUS_LABEL[selected.status]}</Badge>
              {selected.metode === "OTOMATIS" ? (
                <Badge tone="indigo">
                  <Icon name="robot" size={11} /> Disetujui Otomatis
                </Badge>
              ) : (
                <Badge tone="slate">Perlu Persetujuan</Badge>
              )}
              {selected.suratUrl ? (
                <a
                  href={selected.suratUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  <Icon name="external" size={13} /> Lihat lampiran
                </a>
              ) : (
                <span className="text-[11px] text-slate-400">Tanpa lampiran</span>
              )}
            </div>

            {selected.catatanApproval ? (
              <Alert tone={selected.status === "DITOLAK" ? "danger" : "success"} title="Catatan persetujuan">
                {selected.catatanApproval}
              </Alert>
            ) : null}

            {selected.diubahByName ? (
              <p className="text-[11px] text-slate-500">
                Diubah oleh <strong>{selected.diubahByName}</strong> ·{" "}
                {formatWaktuLengkap(selected.updatedAt)}
              </p>
            ) : (
              <p className="text-[11px] text-slate-500">Belum diproses admin.</p>
            )}

            {aksi ? (
              <div className={cn("rounded-xl border p-3", aksi === "TOLAK" ? "border-rose-200 bg-rose-50" : "border-emerald-200 bg-emerald-50")}>
                <Field
                  label={aksi === "TOLAK" ? "Catatan Penolakan" : "Catatan Persetujuan (opsional)"}
                  required={aksi === "TOLAK"}
                  hint={
                    aksi === "TOLAK"
                      ? "Catatan penolakan akan langsung terlihat peserta pada portal."
                      : "Catatan akan tersimpan pada riwayat pengajuan."
                  }
                >
                  <TextArea
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder={
                      aksi === "TOLAK"
                        ? "Contoh: Bertepatan dengan jadwal pendampingan bidang."
                        : "Contoh: Disetujui, lampiran sudah diperiksa."
                    }
                  />
                </Field>
                {error ? <p className="mt-2 text-[11px] font-medium text-rose-700">{error}</p> : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {toast ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </div>
  );
}
