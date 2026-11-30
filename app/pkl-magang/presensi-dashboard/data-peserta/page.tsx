"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "@/lib/session";
import { useToast } from "@/lib/client";
import { apiGet, apiSend } from "@/lib/client";
import { Button, Card, Field, TextInput, Select, TextArea, Modal, Pagination, EmptyState, type BadgeTone, Badge, Alert, cn, Spinner, PageHeader } from "@/components/ui";
import { HttpError } from "@/lib/http";
import { Icon, Avatar } from "@/components/icons";

type Peserta = {
  id: string;
  nomorId: string;
  nama: string;
  jenis: "PKL" | "MAGANG";
  sekolah: string;
  jurusan: string | null;
  bidang: string;
  status: string;
  fotoUrl: string | null;
  suratUrl: string | null;
  nohp: string | null;
  email: string | null;
  alamat: string | null;
  tanggalMulai: string;
  tanggalSelesai: string;
  userId: string | null;
};

type StatusPeserta = "AKTIF" | "TIDAK_AKTIF" | "SELESAI";

const STATUS_OPT = [
  { value: "AKTIF", label: "Aktif" },
  { value: "TIDAK_AKTIF", label: "Tidak Aktif" },
  { value: "SELESAI", label: "Selesai" },
] as const;

const JENIS_OPT = [
  { value: "PKL", label: "PKL" },
  { value: "MAGANG", label: "Magang" },
] as const;

const BIDANG_LIST = [
  "Perencanaan, Pengendalian dan Evaluasi Pembangunan Daerah",
  "Riset dan Inovasi Daerah",
  "Pemerintahan dan Pembangunan Manusia",
  "Ekonomi dan Sumber Daya Alam",
  "Infrastruktur dan Kewilayahan",
  "Sekretariat",
];

export default function DataPesertaPage() {
  const { user, loading: sessLoading } = useSession();
  const { toast, showToast } = useToast();
  const [q, setQ] = useState("");
  const [statusFilter, setStatus] = useState("");
  const [jenisFilter, setJenis] = useState("");
  const [data, setData] = useState<Peserta[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [perPage] = useState(10);
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);
  const [suratPreview, setSuratPreview] = useState<string | null>(null);
  const [suratName, setSuratName] = useState<string>("");

  const formRef = useRef<HTMLFormElement>(null);
  const fileInputFoto = useRef<HTMLInputElement>(null);
  const fileInputSurat = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (statusFilter) params.set("status", statusFilter);
      if (jenisFilter) params.set("jenis", jenisFilter);
      params.set("limit", String(perPage));
      params.set("offset", String((page - 1) * perPage));
      const res = await apiGet<{ total: number; data: Peserta[] }>(`/api/peserta?${params}`);
      setData(res.data);
      setTotal(res.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat data peserta.");
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, jenisFilter, page, perPage]);

  useEffect(() => {
    if (sessLoading) return;
    load();
  }, [load, sessLoading]);

  const openAdd = () => {
    setEditId(null);
    setAddOpen(true);
    setError(null);
    setFotoPreview(null);
    setSuratPreview(null);
    setSuratName("");
  };

  const openEdit = (p: Peserta) => {
    setEditId(p.id);
    setAddOpen(true);
    setError(null);
    setFotoPreview(p.fotoUrl ? `/api/files/${encodeURIComponent(p.fotoUrl)}` : null);
    setSuratPreview(p.suratUrl ? `/api/files/${encodeURIComponent(p.suratUrl)}` : null);
    setSuratName(p.suratUrl ? p.suratUrl.split("/").pop() ?? "" : "");
  };

  const closeModal = () => {
    setAddOpen(false);
    setEditId(null);
    setError(null);
    setFotoPreview(null);
    setSuratPreview(null);
    setSuratName("");
  };

  const ubahStatus = async (id: string, statusBaru: StatusPeserta) => {
    try {
      await apiSend(`/api/peserta`, "PATCH", { id, status: statusBaru });
      showToast("Status peserta berhasil diubah.", "success");
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Gagal mengubah status.", "error");
    }
  };

  const hapus = async () => {
    if (!deleteConfirm) return;
    setSubmitting(true);
    try {
      await apiSend(`/api/peserta?id=${deleteConfirm}`, "DELETE");
      showToast("Peserta berhasil dihapus/dinonaktifkan.", "success");
      setDeleteConfirm(null);
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Gagal menghapus peserta.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const formSubmit = async (data: FormData) => {
    setSubmitting(true);
    setError(null);
    try {
      const nama = data.get("nama") as string;
      const nomorId = data.get("nomorId") as string;
      const jenis = data.get("jenis") as "PKL" | "MAGANG";
      const sekolah = data.get("sekolah") as string;
      const jurusan = (data.get("jurusan") as string) || undefined;
      const bidangId = (data.get("bidangId") as string) || undefined;
      const nohp = (data.get("nohp") as string) || undefined;
      const email = (data.get("email") as string) || undefined;
      const alamat = (data.get("alamat") as string) || undefined;
      const status = data.get("status") as StatusPeserta;
      const tanggalMulai = (data.get("tanggalMulai") as string) || undefined;
      const tanggalSelesai = (data.get("tanggalSelesai") as string) || undefined;
      const password = (data.get("password") as string) || undefined;

      // foto & surat: unggah terlebih dahulu
      let fotoUrl: string | undefined;
      let suratUrl: string | undefined;
      if (fotoPreview) {
        const res = await apiSend<{ uploadPath: string | null }>(`/api/upload`, "POST", { dataUrl: fotoPreview, folder: "presensi", name: nomorId.replace(/[^A-Za-z0-9]/g, "_") + "-foto" });
        fotoUrl = res.uploadPath ?? undefined;
      }
      if (suratPreview) {
        const res = await apiSend<{ uploadPath: string | null }>(`/api/upload`, "POST", { dataUrl: suratPreview, folder: "surat", name: nomorId.replace(/[^A-Za-z0-9]/g, "_") + "-surat" });
        suratUrl = res.uploadPath ?? undefined;
      }

      const body: Record<string, unknown> = {
        nama,
        nomorId,
        jenis,
        sekolah,
        jurusan,
        bidangId,
        nohp,
        email,
        alamat,
        status,
        tanggalMulai: tanggalMulai ?? undefined,
        tanggalSelesai: tanggalSelesai ?? undefined,
        foto: fotoUrl ?? undefined,
        surat: suratUrl ?? undefined,
        password: password || undefined,
      };
      if (editId) body.id = editId;

      await apiSend(`/api/peserta`, editId ? "PATCH" : "POST", body);
      showToast(editId ? "Data peserta berhasil diperbarui." : "Peserta berhasil ditambahkan.", "success");
      closeModal();
      load();
      formRef.current?.reset();
      setFotoPreview(null);
      setSuratPreview(null);
      setSuratName("");
    } catch (e) {
      const msg = e instanceof HttpError ? e.message : e instanceof Error ? e.message : "Gagal menyimpan peserta.";
      setError(msg);
      showToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const pickFoto = (dataUrl: string | null) => {
    setFotoPreview(dataUrl ?? null);
  };

  const pickSurat = (dataUrl: string | null, name: string) => {
    setSuratPreview(dataUrl ?? null);
    setSuratName(name);
  };

  if (sessLoading) return <Spinner label="Memuat sesi…" />;
  if (!user) {
    return <Alert tone="warning" title="Akses ditolak"><p className="text-slate-600">Akun ini tidak memiliki akses ke menu ini. Silakan masuk dengan akun yang sesuai.</p></Alert>;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        icon="users"
        title="Data Peserta"
        description="Kelola peserta PKL/Magang: tambah, edit, dan hapus. Peserta bisa login lewat portal dengan Nomor ID PKL/Magang mereka."
        actions={<Button icon="plus" onClick={openAdd}>Tambah Peserta</Button>}
        badge={                                     <Badge tone="slate"><span className="tabular-nums">{total}</span> peserta</Badge>}
      />

      {error ? <Alert tone="danger" title="Terjadi kesalahan">{error}</Alert> : null}

      <Card>
        <div className="flex flex-wrap gap-3 mb-4">
          <Field label="Cari" className="w-full min-w-[220px] sm:max-w-xs">
            <TextInput
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(1); }}
              placeholder="Nama atau nomor ID…"
              className="w-full"
            />
          </Field>
          <div className="flex gap-2 flex-wrap">
            <Field label="Status" className="min-w-[140px]">
              <Select value={statusFilter} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                <option value="">Semua status</option>
                {STATUS_OPT.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            </Field>
            <Field label="Jenis" className="min-w-[120px]">
              <Select value={jenisFilter} onChange={(e) => { setJenis(e.target.value); setPage(1); }}>
                <option value="">Semua jenis</option>
                {JENIS_OPT.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            </Field>
          </div>
          <button
            type="button"
            onClick={load}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Icon name="refresh" size={14} />
            Muat ulang
          </button>
        </div>

        {loading ? (
          <EmptyState icon="refresh" title="Menampilkan data…" description="Mohon tunggu sebentar." />
        ) : data.length === 0 ? (
          <EmptyState icon="users" title="Belum ada peserta" description="Data peserta yang sesuai filter belum ditemukan. Coba ubah filter atau tambah peserta baru." />
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Peserta</th>
                    <th className="px-4 py-3">Nomor ID</th>
                    <th className="px-4 py-3">Jenis</th>
                    <th className="px-4 py-3">Bidang</th>
                    <th className="px-4 py-3">Sekolah / Universitas</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {data.map((p, i) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <span className="tabular-nums text-slate-400">
                          {i + 1 + (page - 1) * perPage}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {p.fotoUrl ? (
                            <img
                              src={`/api/files/${encodeURIComponent(p.fotoUrl)}`}
                              alt=""
                              className="h-9 w-9 rounded-full object-cover ring-1 ring-slate-200"
                            />
                          ) : (
                            <Avatar name={p.nama} size={36} />
                          )}
                          <span className="font-semibold text-slate-800">{p.nama}</span>
                          {p.status === "SELESAI" && <Badge tone="slate">Selesai</Badge>}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs bg-slate-100 px-2 py-1 rounded-md text-slate-800">
                          {p.nomorId}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                                                                          <Badge
                           tone={
                             (p.jenis === "MAGANG"
                               ? ("indigo" as const)
                               : ("emerald" as const)) as BadgeTone
                           }
                         >
                           {p.jenis}
                         </Badge>            
                      </td>
                      <td className="px-4 py-3 text-slate-700">{p.bidang}</td>
                      <td className="px-4 py-3 text-slate-700">{p.sekolah}</td>
                      <td className="px-4 py-3">
                                                 <Badge
                           tone={
                             p.status === "AKTIF"
                               ? "green"
                               : p.status === "SELESAI"
                               ? "slate"
                               : "amber"
                           } as BadgeTone
                         >
                           {p.status === "AKTIF" ? "Aktif" : p.status === "SELESAI" ? "Selesai" : "Tidak Aktif"}
                         </Badge>            
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <Icon name="edit" size={14} />
                            Ubah
                          </button>
                          {p.status !== "SELESAI" && (
                            <MoreMenu
                              peserta={p}
                              onNonaktifkan={(s) => ubahStatus(p.id, s)}
                              onHapus={() => setDeleteConfirm(p.id)}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} perPage={perPage} total={total} onPage={setPage} />
          </div>
        )}
      </Card>

      <Modal
        open={addOpen}
        onClose={closeModal}
        title={editId ? "Ubah Data Peserta" : "Tambah Peserta"}
        subtitle={editId ? "Perbarui data peserta PKL/Magang." : "Daftarkan peserta PKL/Magang baru. Akun portal dibuat otomatis dengan username = Nomor ID."}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={closeModal} disabled={submitting}>Batal</Button>
                          <Button icon="save" type="submit" disabled={submitting}>
              {submitting ? "Menyimpan…" : "Simpan"}
            </Button>
            {editId && (
              <Button variant="danger" icon="trash" onClick={() => setDeleteConfirm(editId)} disabled={submitting}>
                Hapus
              </Button>
            )}
          </>
        }
      >
        {error && <Alert tone="danger" title="Gagal menyimpan">{error}</Alert>}

        <form
          ref={formRef}
          onSubmit={(e) => {
            e.preventDefault();
            formSubmit(new FormData(e.currentTarget));
          }}
          className="space-y-5"
        >
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Nama lengkap" required>
              <TextInput name="nama" required />
            </Field>
            <Field label="Nomor ID PKL/Magang (username login)" required hint="Peserta login dengan nomor ini.">
              <TextInput name="nomorId" required placeholder="PKL-2026-013 / MGG-2026-013" />
            </Field>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Jenis" required>
              <Select name="jenis" required defaultValue="PKL">
                {JENIS_OPT.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            </Field>
            <Field label="Status" required>
              <Select name="status" required defaultValue="AKTIF">
                {STATUS_OPT.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            </Field>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Bidang Penempatan" required>
              <Select name="bidangId" required defaultValue={BIDANG_LIST[0]}>
                {BIDANG_LIST.map((b, i) => <option key={i} value={b}>{b}</option>)}
              </Select>
            </Field>
            <Field label="Sekolah / Universitas" required>
              <TextInput name="sekolah" required />
            </Field>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Jurusan / Program Studi" hint="Biarkan kosong jika tidak ada.">
              <TextInput name="jurusan" placeholder="Rekayasa Perangkat Lunak" />
            </Field>
            <Field label="Nomor HP" hint="Wajib untuk notifikasi.">
              <TextInput name="nohp" placeholder="0812xxxxxxxx" />
            </Field>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Email">
              <TextInput name="email" type="email" placeholder="peserta@sekolah.ac.id" />
            </Field>
            <Field label="Alamat" hint="Alamat domisili peserta.">
              <TextInput name="alamat" placeholder="Jl. …" />
            </Field>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Tanggal mulai PKL/Magang">
              <input name="tanggalMulai" type="date" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100" />
            </Field>
            <Field label="Tanggal selesai PKL/Magang">
              <input name="tanggalSelesai" type="date" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100" />
            </Field>
          </div>

          <Field label="Foto peserta" hint="Unggah foto dikenal diri (JPG/PNG/WEBP, maks 6 MB).">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => fileInputFoto.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Icon name="camera" size={14} />
                {editId && fotoPreview ? "Ganti foto" : "Pilih foto"}
              </button>
              <div className="relative h-14 w-14 rounded-full overflow-hidden ring-1 ring-slate-200 bg-slate-100 flex-shrink-0">
                {fotoPreview ? (
                  <img src={fotoPreview} alt="" className="h-full w-full object-cover" />
                ) : (
                  <Avatar name={editId ? "" : "?"} size={56} />
                )}
              </div>
              <input
                ref={fileInputFoto}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const dataUrl = await fileToDataUrl(file);
                    pickFoto(dataUrl);
                  } catch {
                    showToast("Gagal membaca file foto.", "error");
                  }
                }}
              />
              <input type="hidden" name="fotoPreview" />
            </div>
          </Field>

          <Field label="Surat Pengantar / Penawaran" hint="Unggah surat berupa PDF atau gambar (maks 6 MB).">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => fileInputSurat.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Icon name="download" size={14} />
                Pilih surat
              </button>
              <span className="text-left min-w-[120px] text-xs text-slate-600">
                {suratName || "Belum memilih surat"}
              </span>
              <input
                ref={fileInputSurat}
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const dataUrl = await fileToDataUrl(file);
                    pickSurat(dataUrl, file.name);
                  } catch {
                    showToast("Gagal membaca file surat.", "error");
                  }
                }}
              />
            </div>
          </Field>

          <Field label="Password akun peserta" required hint="Password login portal. Default: Peserta#2026.">
            <TextInput name="password" type="password" defaultValue="Peserta#2026" placeholder="Peserta#2026" />
          </Field>

          <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
            <p className="font-semibold">Info login peserta</p>
            <p className="mt-0.5">
              Setelah disimpan, peserta bisa login ke portal dengan:<br />
              <strong>Username:</strong> Nomor ID PKL/Magang<br />
              <strong>Password:</strong> password yang Anda beri (default: Peserta#2026)
            </p>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        title="Hapus peserta?"
        subtitle={
          deleteConfirm
            ? "Peserta dengan data presensi tidak boleh dihapus — akan dinonaktifkan. Data presensi tetap tercatat."
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteConfirm(null)}>Batal</Button>
            <Button variant="danger" icon="trash" onClick={hapus} disabled={submitting}>
              {submitting ? "Menghapus…" : "Hapus / Nonaktifkan"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-700">
          Apakah Anda yakin ingin menghapus atau menonaktifkan peserta ini? Data presensi tidak akan dihapus, peserta hanya dinonaktifkan.
        </p>
      </Modal>
    </div>
  );
}

function MoreMenu({ peserta, onNonaktifkan, onHapus }: {
  peserta: Peserta;
  onNonaktifkan: (s: StatusPeserta) => void;
  onHapus: () => void;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const timer = setTimeout(close, 1200);
    return () => clearTimeout(timer);
  }, [open]);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
      >
        <Icon name="chevronRight" size={14} />
        More
      </button>
      {open && (
        <div className="absolute right-0 z-10 mt-1 w-42 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          <button
            type="button"
            onClick={() => { onNonaktifkan("TIDAK_AKTIF"); setOpen(false); }}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
          >
            <Icon name="user" size={14} />
            Tandai tidak aktif
          </button>
          {peserta.status === "TIDAK_AKTIF" && (
            <button
              type="button"
              onClick={() => { onNonaktifkan("AKTIF"); setOpen(false); }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
            >
              <Icon name="check" size={14} />
              Tandai aktif kembali
            </button>
          )}
          <div className="my-1 border-t border-slate-100" />
          <button
            type="button"
            onClick={() => { onHapus(); setOpen(false); }}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs text-rose-700 hover:bg-rose-50"
          >
            <Icon name="trash" size={14} />
            Hapus
          </button>
        </div>
      )}
    </div>
  );
}

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Gagal membaca file."));
    reader.readAsDataURL(file);
  });
}
