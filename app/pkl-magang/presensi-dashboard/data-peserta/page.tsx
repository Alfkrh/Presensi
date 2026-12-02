"use client";

import { useEffect, useState } from "react";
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
  TextArea,
  TextInput,
  Toast,
  type BadgeTone,
} from "@/components/ui";
import { apiGet, apiSend, useToast } from "@/lib/client";
import { fileToCompressedDataUrl } from "@/lib/image";
import { hasPermission, useSession } from "@/lib/session";

type Peserta = {
  id: string;
  nomorId: string;
  nama: string;
  jenis: string;
  sekolah: string;
  jurusan: string | null;
  bidang: string;
  bidangId: string | null;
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

type Bidang = { id: string; nama: string };

const STATUS: Record<string, { tone: BadgeTone; label: string }> = {
  AKTIF: { tone: "green", label: "Aktif" },
  TIDAK_AKTIF: { tone: "slate", label: "Nonaktif" },
  SELESAI: { tone: "indigo", label: "Selesai" },
};

const JENIS: Record<string, { tone: BadgeTone; label: string }> = {
  PKL: { tone: "green", label: "PKL" },
  MAGANG: { tone: "indigo", label: "Magang" },
};

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function tanggal(iso: string | null): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  if (!y || !m || !d) return "—";
  return `${Number(d)} ${BULAN[Number(m) - 1] ?? m} ${y}`;
}

function fileUrl(path: string | null): string | null {
  if (!path) return null;
  return "/api/files/" + path.split("/").map(encodeURIComponent).join("/");
}

function inisial(nama: string): string {
  return nama
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export default function DataPesertaPage() {
  const { user, loading: sessionLoading } = useSession("admin");
  const { toast, showToast } = useToast();
  const canManage = hasPermission(user, "pkl.peserta.manage");

  const [rows, setRows] = useState<Peserta[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [jenis, setJenis] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [refresh, setRefresh] = useState(0);

  const [bidang, setBidang] = useState<Bidang[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Peserta | null>(null);
  const [hapus, setHapus] = useState<Peserta | null>(null);
  const [menghapus, setMenghapus] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(qInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [qInput]);

  useEffect(() => {
    apiGet<{ data: Bidang[] }>("/api/bidang")
      .then((res) => setBidang(res.data))
      .catch(() => setBidang([]));
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    if (jenis) params.set("jenis", jenis);
    params.set("limit", String(perPage));
    params.set("offset", String((page - 1) * perPage));
    apiGet<{ total: number; data: Peserta[] }>(`/api/peserta?${params.toString()}`)
      .then((res) => {
        if (!alive) return;
        setRows(res.data);
        setTotal(res.total);
      })
      .catch((err: Error) => {
        if (alive) setError(err.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [q, status, jenis, page, perPage, refresh]);

  const bukaTambah = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const bukaEdit = (p: Peserta) => {
    setEditing(p);
    setDialogOpen(true);
  };

  const nonaktifkan = async () => {
    if (!hapus) return;
    setMenghapus(true);
    try {
      const res = await apiSend<{ note?: string }>(`/api/peserta?id=${hapus.id}`, "DELETE");
      showToast(res.note ?? "Peserta dinonaktifkan.");
      setHapus(null);
      setRefresh((n) => n + 1);
    } catch (err) {
      showToast((err as Error).message, "error");
    } finally {
      setMenghapus(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        icon="users"
        title="Data Peserta"
        description="Kelola data peserta PKL/Magang. Nomor ID peserta sekaligus menjadi username untuk masuk ke portal presensi."
        actions={
          canManage ? (
            <Button icon="plus" onClick={bukaTambah}>
              Tambah Peserta
            </Button>
          ) : null
        }
      />

      <Alert tone="info" title="Nomor ID dibuat otomatis">
        Saat menambah peserta, Nomor ID dibuat otomatis: <strong>PKL-2026-023</strong> untuk PKL dan{" "}
        <strong>MGG-2026-023</strong> untuk Magang (urut per jenis dan tahun). Nomor ID itu dipakai
        peserta untuk masuk di halaman <strong>/pkl-magang/presensi-peserta/masuk</strong> dengan kata
        sandi awal <strong>Peserta#2026</strong>.
      </Alert>

      <Card padded={false}>
        <div className="flex flex-col gap-2 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            </span>
            <TextInput
              value={qInput}
              onChange={(e) => setQInput(e.target.value)}
              placeholder="Cari nama atau Nomor ID…"
              className="pl-9"
              aria-label="Cari peserta"
            />
          </div>
          <Select
            value={jenis}
            onChange={(e) => {
              setJenis(e.target.value);
              setPage(1);
            }}
            aria-label="Filter jenis"
            className="sm:w-36"
          >
            <option value="">Semua jenis</option>
            <option value="PKL">PKL</option>
            <option value="MAGANG">Magang</option>
          </Select>
          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            aria-label="Filter status"
            className="sm:w-40"
          >
            <option value="">Semua status</option>
            <option value="AKTIF">Aktif</option>
            <option value="TIDAK_AKTIF">Nonaktif</option>
            <option value="SELESAI">Selesai</option>
          </Select>
        </div>

        {sessionLoading || (loading && rows.length === 0) ? (
          <Spinner />
        ) : error ? (
          <div className="p-4">
            <Alert tone="danger" title="Gagal memuat data peserta">
              {error}
            </Alert>
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon="users"
            title="Belum ada peserta"
            description="Tambahkan peserta PKL/Magang beserta Nomor ID-nya agar bisa login ke portal presensi."
            action={
              canManage ? (
                <Button size="sm" icon="plus" onClick={bukaTambah}>
                  Tambah Peserta
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Peserta</th>
                  <th className="px-4 py-3 font-semibold">Nomor ID</th>
                  <th className="px-4 py-3 font-semibold">Jenis</th>
                  <th className="px-4 py-3 font-semibold">Sekolah / Jurusan</th>
                  <th className="px-4 py-3 font-semibold">Bidang</th>
                  <th className="px-4 py-3 font-semibold">Periode</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((p) => {
                  const st = STATUS[p.status] ?? { tone: "slate" as BadgeTone, label: p.status };
                  const jn = JENIS[p.jenis] ?? { tone: "slate" as BadgeTone, label: p.jenis };
                  const foto = fileUrl(p.fotoUrl);
                  return (
                    <tr key={p.id} className="align-top hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {foto ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={foto}
                              alt={`Foto ${p.nama}`}
                              className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
                            />
                          ) : (
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-100">
                              {inisial(p.nama)}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-800">{p.nama}</p>
                            <p className="truncate text-[11px] text-slate-500">
                              {p.nohp || p.email || "—"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] font-semibold text-slate-700">
                          {p.nomorId}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={jn.tone}>{jn.label}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-800">{p.sekolah}</p>
                        <p className="text-[11px] text-slate-500">{p.jurusan || "—"}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{p.bidang}</td>
                      <td className="px-4 py-3 text-[11px] text-slate-600">
                        {tanggal(p.tanggalMulai)}
                        <br />
                        <span className="text-slate-400">s.d.</span> {tanggal(p.tanggalSelesai)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={st.tone} dot>
                          {st.label}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            icon="edit"
                            onClick={() => bukaEdit(p)}
                            disabled={!canManage}
                          >
                            Ubah
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            icon="trash"
                            className="text-rose-600 hover:bg-rose-50"
                            onClick={() => setHapus(p)}
                            disabled={!canManage || p.status === "TIDAK_AKTIF"}
                          >
                            Nonaktifkan
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {rows.length > 0 ? (
          <Pagination
            page={page}
            perPage={perPage}
            total={total}
            onPage={setPage}
            onPerPage={(n) => {
              setPerPage(n);
              setPage(1);
            }}
          />
        ) : null}
      </Card>

      <PesertaDialog
        key={editing ? editing.id : "baru"}
        open={dialogOpen}
        edit={editing}
        bidang={bidang}
        onClose={() => setDialogOpen(false)}
        onSaved={(message) => {
          setDialogOpen(false);
          showToast(message);
          setRefresh((n) => n + 1);
        }}
      />

      <Modal
        open={!!hapus}
        onClose={() => setHapus(null)}
        title="Nonaktifkan peserta?"
        subtitle={hapus ? `${hapus.nama} · ${hapus.nomorId}` : undefined}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setHapus(null)}>
              Batal
            </Button>
            <Button variant="danger" icon="trash" onClick={nonaktifkan} disabled={menghapus}>
              {menghapus ? "Memproses…" : "Nonaktifkan"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Peserta tidak bisa login lagi dan statusnya menjadi <strong>Nonaktif</strong>. Riwayat
          presensi, izin, dan jurnal tetap tersimpan. Untuk mengaktifkan kembali, ubah status
          peserta menjadi <strong>Aktif</strong>.
        </p>
      </Modal>

      {toast ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </div>
  );
}

function PesertaDialog({
  open,
  edit,
  bidang,
  onClose,
  onSaved,
}: {
  open: boolean;
  edit: Peserta | null;
  bidang: Bidang[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [nama, setNama] = useState(edit?.nama ?? "");
  const [nomorId, setNomorId] = useState(edit?.nomorId ?? "");
  const [nomorOtomatis, setNomorOtomatis] = useState(!edit);
  const [jenis, setJenis] = useState(edit?.jenis ?? "PKL");
  const [sekolah, setSekolah] = useState(edit?.sekolah ?? "");
  const [jurusan, setJurusan] = useState(edit?.jurusan ?? "");
  const [bidangId, setBidangId] = useState(edit?.bidangId ?? "");
  const [nohp, setNohp] = useState(edit?.nohp ?? "");
  const [email, setEmail] = useState(edit?.email ?? "");
  const [alamat, setAlamat] = useState(edit?.alamat ?? "");
  const [status, setStatus] = useState(edit?.status ?? "AKTIF");
  const [tanggalMulai, setTanggalMulai] = useState(edit?.tanggalMulai?.slice(0, 10) ?? "");
  const [tanggalSelesai, setTanggalSelesai] = useState(edit?.tanggalSelesai?.slice(0, 10) ?? "");
  const [password, setPassword] = useState("");
  const [foto, setFoto] = useState<string | null>(null);
  const [surat, setSurat] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Nomor ID peserta baru dibuat otomatis sesuai jenis (PKL-2026-023 / MGG-2026-023).
  useEffect(() => {
    if (edit || !open || !nomorOtomatis) return;
    let alive = true;
    apiGet<{ nomorId: string }>(`/api/peserta/nomor-id?jenis=${jenis}`)
      .then((res) => {
        if (alive) setNomorId(res.nomorId);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [edit, open, jenis, nomorOtomatis]);

  const pilihFoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      setFoto(await fileToCompressedDataUrl(file, 700, 0.8));
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const pilihSurat = async (file: File | undefined) => {
    if (!file) return;
    try {
      setSurat(await fileToCompressedDataUrl(file, 1400, 0.8));
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const simpan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!surat && !edit?.suratUrl) {
      setError("Surat PKL/Magang wajib diunggah (JPG/PNG/PDF maksimal 6 MB).");
      return;
    }
    setMenyimpan(true);
    const payload = {
      id: edit?.id,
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
      tanggalMulai,
      tanggalSelesai,
      password: password || undefined,
      foto: foto ?? undefined,
      surat: surat ?? undefined,
    };
    try {
      if (edit) {
        await apiSend("/api/peserta", "PATCH", payload);
        onSaved("Data peserta diperbarui.");
      } else {
        await apiSend("/api/peserta", "POST", payload);
        onSaved("Peserta ditambahkan. Peserta sudah bisa login memakai Nomor ID.");
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setMenyimpan(false);
    }
  };

  const fotoLama = fileUrl(edit?.fotoUrl ?? null);
  const suratLama = fileUrl(edit?.suratUrl ?? null);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={edit ? "Ubah Data Peserta" : "Tambah Peserta"}
              subtitle={
          edit
            ? `${edit.nama} · ${edit.nomorId}`
            : "Nomor ID dibuat otomatis dan dipakai peserta untuk login ke portal presensi."
        }
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={menyimpan}>
            Batal
          </Button>
          <Button type="submit" form="form-peserta" icon="check" disabled={menyimpan}>
            {menyimpan ? "Menyimpan…" : edit ? "Simpan Perubahan" : "Tambah Peserta"}
          </Button>
        </>
      }
    >
      <form id="form-peserta" onSubmit={simpan} className="space-y-4">
        {error ? (
          <Alert tone="danger" title="Tidak dapat menyimpan">
            {error}
          </Alert>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nama lengkap" required>
            <TextInput value={nama} onChange={(e) => setNama(e.target.value)} required placeholder="Nama peserta" />
          </Field>
          <Field
            label="Nomor ID PKL/Magang"
            required
            hint={
              edit
                ? "Dipakai untuk login, boleh diubah bila perlu."
                : nomorOtomatis
                  ? "Dibuat otomatis sesuai jenis & tahun. Ketik untuk mengubah manual."
                  : "Nomor ID diisi manual. Kosongkan field ini untuk memakai nomor otomatis lagi."
            }
          >
            <TextInput
              value={nomorId}
              onChange={(e) => {
                const value = e.target.value.toUpperCase();
                setNomorId(value);
                // Kosongkan field untuk kembali memakai nomor otomatis.
                setNomorOtomatis(value.trim() === "");
              }}
              required
              placeholder="PKL-2026-013"
              className="font-mono"
            />
          </Field>
          <Field label="Jenis peserta" required>
            <Select
              value={jenis}
              onChange={(e) => setJenis(e.target.value)}
              required
            >
              <option value="PKL">PKL</option>
              <option value="MAGANG">Magang</option>
            </Select>
          </Field>
          <Field label="Status" required>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} required>
              <option value="AKTIF">Aktif</option>
              <option value="TIDAK_AKTIF">Nonaktif</option>
              <option value="SELESAI">Selesai</option>
            </Select>
          </Field>
          <Field label="Sekolah / Universitas" required>
            <TextInput value={sekolah} onChange={(e) => setSekolah(e.target.value)} required placeholder="SMK Negeri 1 Bogor" />
          </Field>
          <Field label="Jurusan">
            <TextInput value={jurusan} onChange={(e) => setJurusan(e.target.value)} placeholder="Rekayasa Perangkat Lunak" />
          </Field>
          <Field label="Bidang penempatan" required>
            <Select value={bidangId} onChange={(e) => setBidangId(e.target.value)} required>
              <option value="">Pilih bidang…</option>
              {bidang.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nama}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Nomor HP">
            <TextInput value={nohp} onChange={(e) => setNohp(e.target.value)} placeholder="08xxxxxxxxxx" inputMode="tel" />
          </Field>
          <Field label="Email">
            <TextInput value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="nama@email.com" />
          </Field>
          <Field label="Kata sandi portal" hint={edit ? "Kosongkan jika tidak diubah." : "Kosongkan untuk memakai Peserta#2026."}>
            <TextInput
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              minLength={6}
              placeholder={edit ? "••••••" : "Peserta#2026"}
              autoComplete="new-password"
            />
          </Field>
          <Field label="Tanggal mulai">
            <TextInput value={tanggalMulai} onChange={(e) => setTanggalMulai(e.target.value)} type="date" />
          </Field>
          <Field label="Tanggal selesai">
            <TextInput value={tanggalSelesai} onChange={(e) => setTanggalSelesai(e.target.value)} type="date" />
          </Field>
        </div>

        <Field label="Alamat">
          <TextArea value={alamat} onChange={(e) => setAlamat(e.target.value)} placeholder="Alamat domisili peserta" />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="text-xs font-semibold text-slate-700">Foto peserta</p>
            <div className="mt-2 flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-slate-400">
                {foto || fotoLama ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={foto ?? fotoLama ?? ""} alt="Pratinjau foto" className="h-12 w-12 object-cover" />
                ) : (
                  <span className="text-[11px]">3x4</span>
                )}
              </span>
              <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                Pilih foto
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => pilihFoto(e.target.files?.[0])}
                />
              </label>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="text-xs font-semibold text-slate-700">
              Surat PKL/Magang <span className="text-rose-500">*</span>
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                {surat || suratLama ? "Ganti surat" : "Unggah surat"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="hidden"
                  onChange={(e) => pilihSurat(e.target.files?.[0])}
                />
              </label>
              {surat || suratLama ? (
                <a
                  href={surat ?? suratLama ?? "#"}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-emerald-700 underline"
                >
                  Lihat surat
                </a>
              ) : (
                <span className="text-[11px] text-slate-500">
                  Wajib diunggah · JPG/PNG/PDF maksimal 6 MB
                </span>
              )}
            </div>
          </div>
        </div>
      </form>
    </Modal>
  );
}
