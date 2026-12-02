"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { MapPicker } from "@/components/Map";
import { PresensiManualModal } from "@/components/PresensiManualModal";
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
  Tabs,
  TextInput,
  Toast,
  buttonClass,
  cn,
  inputClass,
} from "@/components/ui";
import { apiGet, apiSend, useToast } from "@/lib/client";
import { getCurrentPosition, geoErrorMessage } from "@/lib/geolocation";
import { JENIS_IZIN } from "@/lib/permissions";
import { hasPermission, useSession } from "@/lib/session";
import { BULAN, formatTanggal, wibDate } from "@/lib/time";

type Jadwal = {
  id: string;
  hari: number;
  mode_kerja: "WFO" | "WFH" | "NONAKTIF";
  jam_masuk: string;
  jam_pulang: string;
  toleransi_menit: number;
  is_active: boolean;
};

type Lokasi = {
  id: string;
  nama_lokasi: string;
  alamat: string | null;
  latitude: number;
  longitude: number;
  radius_meter: number;
  is_active: boolean;
};

type Approval = {
  id: string;
  jenis: string;
  metode: "PERLU_PERSETUJUAN" | "OTOMATIS";
  diubah_by_name: string | null;
  updated_at: string;
};

const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const URUTAN_HARI = [1, 2, 3, 4, 5, 6, 0];

function waktuLengkap(value: string | null) {
  if (!value) return "-";
  const d = new Date(value.replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return value;
  return `${formatTanggal(wibDate(d))} · ${new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d)} WIB`;
}

export default function PengaturanPresensiPage() {
  const { user } = useSession("admin");
  const { toast, showToast } = useToast();
  const [tab, setTab] = useState<"jadwal" | "lokasi" | "approval">("jadwal");
  const [pendingTab, setPendingTab] = useState<"jadwal" | "lokasi" | "approval" | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [jadwal, setJadwal] = useState<Jadwal[]>([]);
  const [jadwalBase, setJadwalBase] = useState<Jadwal[]>([]);
  const [aktif, setAktif] = useState(true);
  const [aktifBase, setAktifBase] = useState(true);
  const [hariAktif, setHariAktif] = useState("");
  const [ringkasanMode, setRingkasanMode] = useState("");
  const [libur, setLibur] = useState<Array<{ tanggal: string; nama: string; jenis: string }>>([]);

  const [lokasi, setLokasi] = useState<Lokasi | null>(null);
  const [lokasiBase, setLokasiBase] = useState<Lokasi | null>(null);

  const [approval, setApproval] = useState<Approval[]>([]);
  const [approvalEdits, setApprovalEdits] = useState<Record<string, Approval["metode"]>>({});

  const [ujiLat, setUjiLat] = useState("");
  const [ujiLng, setUjiLng] = useState("");
  const [ujiResult, setUjiResult] = useState<
    null | { dalamRadius: boolean; jarak: number; radius: number; namaLokasi: string }
  >(null);
  const [ujiError, setUjiError] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [dummyOpen, setDummyOpen] = useState(false);
  const [dummyBusy, setDummyBusy] = useState(false);
  const [dummyProgress, setDummyProgress] = useState("");
  const [dummyHasil, setDummyHasil] = useState<string | null>(null);

  const canManage = hasPermission(user, "pkl.presensi.settings_manage");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [j, l, a] = await Promise.all([
        apiGet<{ jadwal: Jadwal[]; aktif: boolean; hariAktif: string; ringkasanMode: string; libur: typeof libur }>(
          "/api/settings/jadwal",
        ),
        apiGet<{ lokasi: Lokasi | null }>("/api/settings/lokasi"),
        apiGet<{ items: Approval[] }>("/api/settings/approval"),
      ]);
      setJadwal(j.jadwal);
      setJadwalBase(j.jadwal);
      setAktif(j.aktif);
      setAktifBase(j.aktif);
      setHariAktif(j.hariAktif);
      setRingkasanMode(j.ringkasanMode);
      setLibur(j.libur);
      setLokasi(l.lokasi);
      setLokasiBase(l.lokasi);
      setApproval(a.items);
      setApprovalEdits(
        Object.fromEntries(a.items.map((i) => [i.jenis, i.metode])) as Record<string, Approval["metode"]>,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat pengaturan presensi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const jadwalDirty = useMemo(
    () => JSON.stringify(jadwal) !== JSON.stringify(jadwalBase) || aktif !== aktifBase,
    [jadwal, jadwalBase, aktif, aktifBase],
  );
  const lokasiDirty = useMemo(
    () => JSON.stringify(lokasi) !== JSON.stringify(lokasiBase),
    [lokasi, lokasiBase],
  );
  const approvalDirty = useMemo(
    () => approval.some((a) => approvalEdits[a.jenis] !== a.metode),
    [approval, approvalEdits],
  );
  const dirty = tab === "jadwal" ? jadwalDirty : tab === "lokasi" ? lokasiDirty : approvalDirty;

  const requestTab = (next: "jadwal" | "lokasi" | "approval") => {
    if (next === tab) return;
    if (dirty) setPendingTab(next);
    else setTab(next);
  };

  const ubahJadwal = (hari: number, patch: Partial<Jadwal>) => {
    setJadwal((prev) => prev.map((j) => (j.hari === hari ? { ...j, ...patch } : j)));
  };

  const simpanJadwal = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await apiSend<{ jadwal: Jadwal[] }>("/api/settings/jadwal", "PUT", {
        aktif,
        jadwal: jadwal.map((j) => ({
          hari: j.hari,
          mode_kerja: j.mode_kerja,
          jam_masuk: j.jam_masuk.slice(0, 5),
          jam_pulang: j.jam_pulang.slice(0, 5),
        })),
      });
      setJadwal(res.jadwal);
      setJadwalBase(res.jadwal);
      setAktifBase(aktif);
      showToast("Jadwal presensi tersimpan.");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan jadwal.");
    } finally {
      setSaving(false);
    }
  };

  const simpanLokasi = async () => {
    if (!lokasi) return;
    setSaving(true);
    setError(null);
    try {
      const res = await apiSend<{ lokasi: Lokasi }>("/api/settings/lokasi", "PUT", lokasi);
      setLokasi(res.lokasi);
      setLokasiBase(res.lokasi);
      showToast("Lokasi & geofence tersimpan.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan lokasi.");
    } finally {
      setSaving(false);
    }
  };

  const gunakanLokasiSaatIni = async (target: "form" | "uji") => {
    try {
      const pos = await getCurrentPosition();
      if (target === "form" && lokasi) {
        setLokasi({ ...lokasi, latitude: Number(pos.lat.toFixed(7)), longitude: Number(pos.lng.toFixed(7)) });
      } else {
        setUjiLat(String(pos.lat));
        setUjiLng(String(pos.lng));
      }
      showToast(`Lokasi perangkat: ${pos.lat.toFixed(6)}, ${pos.lng.toFixed(6)} (akurasi ±${pos.accuracy} m)`);
    } catch (err) {
      showToast(geoErrorMessage(err), "error");
    }
  };

  const ujiGeofence = async (latStr = ujiLat, lngStr = ujiLng) => {
    setUjiError(null);
    setUjiResult(null);
    try {
      const res = await apiSend<{
        dalamRadius: boolean;
        jarak: number;
        radius: number;
        namaLokasi: string;
      }>("/api/settings/lokasi/uji", "POST", {
        latitude: Number(latStr),
        longitude: Number(lngStr),
      });
      setUjiResult(res);
    } catch (err) {
      setUjiError(err instanceof Error ? err.message : "Gagal menguji geofence.");
    }
  };

  const isiDataDummy = async () => {
    setDummyOpen(false);
    setDummyBusy(true);
    setDummyProgress("");
    setDummyHasil(null);
    setError(null);
    const today = wibDate();
    const tahun = Number(today.slice(0, 4));
    const bulanTerakhir = Number(today.slice(5, 7));
    let presensi = 0;
    let izin = 0;
    let jurnal = 0;
    try {
      for (let bulan = 1; bulan <= bulanTerakhir; bulan++) {
        setDummyProgress(`Mengisi ${BULAN[bulan - 1]} ${tahun}…`);
        const res = await apiSend<{ presensi: number; izin: number; jurnal: number }>(
          "/api/settings/dummy",
          "POST",
          { bulan, tahun },
        );
        presensi += res.presensi;
        izin += res.izin;
        jurnal += res.jurnal;
      }
      setDummyProgress("");
      setDummyHasil(
        `Selesai: ${presensi} presensi, ${izin} izin, dan ${jurnal} jurnal contoh dibuat untuk ${BULAN[0]}–${BULAN[bulanTerakhir - 1]} ${tahun}.`,
      );
      showToast("Data contoh selesai dibuat.");
    } catch (err) {
      setDummyProgress("");
      setError(err instanceof Error ? err.message : "Gagal membuat data contoh.");
    } finally {
      setDummyBusy(false);
    }
  };

  const simpanApproval = async (jenisList?: string[]) => {
    setSaving(true);
    setError(null);
    try {
      const items = (jenisList ?? approval.map((a) => a.jenis))
        .map((jenis) => ({ jenis, metode: approvalEdits[jenis] }))
        .filter((i) => i.metode);
      const res = await apiSend<{ items: Approval[] }>("/api/settings/approval", "PUT", { items });
      setApproval(res.items);
      setApprovalEdits(
        Object.fromEntries(res.items.map((i) => [i.jenis, i.metode])) as Record<string, Approval["metode"]>,
      );
      showToast("Pengaturan approval tersimpan.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan approval.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        icon="settings"
        title="Pengaturan Presensi"
        description="Atur jadwal kerja, lokasi & geofence, serta metode persetujuan izin. Hanya pengguna dengan permission pkl.presensi.settings_manage yang dapat menyimpan."
        badge={<Badge tone="indigo">Akses Admin</Badge>}
        actions={
          <Button variant="secondary" icon="refresh" onClick={load}>
            Muat Ulang
          </Button>
        }
      />

      {!canManage ? (
        <Alert tone="warning" title="Mode baca saja">
          Peran Anda dapat melihat pengaturan, tetapi perubahan hanya dapat dilakukan Admin PKL atau
          Superadmin. Tombol simpan disembunyikan dan input dinonaktifkan.
        </Alert>
      ) : null}

      {error ? <Alert tone="danger">{error}</Alert> : null}

      <Tabs
        items={[
          { key: "jadwal", label: "Jadwal Presensi" },
          { key: "lokasi", label: "Lokasi & Geofence" },
          { key: "approval", label: "Approval" },
        ]}
        active={tab}
        onChange={(k) => requestTab(k as typeof tab)}
      />

      {loading ? (
        <Card>
          <Spinner label="Memuat pengaturan…" />
        </Card>
      ) : tab === "jadwal" ? (
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Icon name="calendar" size={20} />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-slate-900">Jadwal Presensi PKL &amp; Magang</p>
                    <Badge tone="indigo">Akses Admin</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Hari aktif: {hariAktif || "—"} · Mode: {ringkasanMode || "—"}
                    {!aktif ? " · Jadwal dinonaktifkan" : ""}
                  </p>
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
                {aktif ? "Aktif" : "Nonaktif"}
                <button
                  type="button"
                  role="switch"
                  aria-checked={aktif}
                  disabled={!canManage}
                  onClick={() => setAktif((v) => !v)}
                  className={cn(
                    "relative h-6 w-11 rounded-full transition-colors",
                    aktif ? "bg-emerald-600" : "bg-slate-300",
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform",
                      aktif ? "left-[22px]" : "left-0.5",
                    )}
                  />
                </button>
              </label>
            </div>
          </Card>

          <Alert tone="info">
            Hari libur nasional dan cuti bersama diambil dari modul <strong>Sistem &amp; Hak Akses → Hari Libur &amp; Cuti Bersama</strong>.
            Saat ini tersedia {libur.length} hari libur referensi, misalnya{" "}
            {libur[0] ? `${libur[0].nama} (${formatTanggal(libur[0].tanggal)})` : "belum ada data"}.
            Hari libur tidak disimpan pada tabel presensi.
          </Alert>

          <Card padded={false}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
              <p className="text-xs font-semibold text-slate-700">Konfigurasi 7 hari</p>
              <Button
                variant="soft"
                size="sm"
                icon="clock"
                disabled={!canManage}
                onClick={() =>
                  setJadwal((prev) =>
                    prev.map((j) => ({ ...j, jam_masuk: "07:30", jam_pulang: "16:00" })),
                  )
                }
              >
                Samakan Jam Semua Hari (07:30–16:00)
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-2.5 font-semibold">Hari</th>
                    <th className="px-4 py-2.5 font-semibold">Mode Kerja</th>
                    <th className="px-4 py-2.5 font-semibold">Jam Masuk</th>
                    <th className="px-4 py-2.5 font-semibold">Jam Pulang</th>
                  </tr>
                </thead>
                <tbody>
                  {URUTAN_HARI.map((hari) => {
                    const row = jadwal.find((j) => j.hari === hari);
                    if (!row) return null;
                    const off = row.mode_kerja === "NONAKTIF";
                    return (
                      <tr key={hari} className="border-b border-slate-100 last:border-0">
                        <td className="px-4 py-2.5">
                          <span
                            className={cn(
                              "text-xs font-semibold",
                              off ? "text-slate-400" : "text-slate-800",
                            )}
                          >
                            {HARI[hari]}
                          </span>
                          {off ? <span className="ml-2 text-[10px] text-slate-400">nonaktif</span> : null}
                        </td>
                        <td className="px-4 py-2.5">
                          <Select
                            value={row.mode_kerja}
                            disabled={!canManage}
                            onChange={(e) =>
                              ubahJadwal(hari, { mode_kerja: e.target.value as Jadwal["mode_kerja"] })
                            }
                            className="w-40 py-1.5 text-xs"
                          >
                            <option value="WFO">WFO</option>
                            <option value="WFH">WFH</option>
                            <option value="NONAKTIF">NONAKTIF</option>
                          </Select>
                        </td>
                        <td className="px-4 py-2.5">
                          <input
                            type="time"
                            value={row.jam_masuk.slice(0, 5)}
                            disabled={!canManage || off}
                            onChange={(e) => ubahJadwal(hari, { jam_masuk: e.target.value })}
                            className={cn(inputClass, "w-32 py-1.5 text-xs")}
                          />
                        </td>
                        <td className="px-4 py-2.5">
                          <input
                            type="time"
                            value={row.jam_pulang.slice(0, 5)}
                            disabled={!canManage || off}
                            onChange={(e) => ubahJadwal(hari, { jam_pulang: e.target.value })}
                            className={cn(inputClass, "w-32 py-1.5 text-xs")}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                <Icon name="clock" size={18} />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900">Presensi Pulang Manual</p>
                <p className="mt-0.5 max-w-2xl text-xs text-slate-500">
                  Tidak ada presensi pulang otomatis. Peserta yang lupa presensi pulang dicatat
                  operator melalui <strong>Input Presensi Manual</strong> — hanya untuk tanggal yang
                  sudah memiliki presensi masuk dan belum ada presensi pulang.
                </p>
                <Button variant="secondary" size="sm" className="mt-2" icon="plus" onClick={() => setManualOpen(true)}>
                  Buka Input Presensi Manual
                </Button>
              </div>
            </div>
          </Card>

          <Card>
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <Icon name="download" size={18} />
              </span>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-slate-900">Data Contoh (Dummy)</p>
                  <Badge tone="indigo">Akses Admin</Badge>
                </div>
                <p className="mt-0.5 max-w-2xl text-xs text-slate-500">
                  Membuat presensi, izin, keterlambatan, dan jurnal harian contoh untuk semua peserta
                  dari Januari sampai bulan berjalan. Tanggal mulai/selesai peserta yang lebih pendek
                  dari periode ikut disesuaikan. Data yang sudah ada tidak ditimpa.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-2"
                  icon="download"
                  disabled={!canManage || dummyBusy}
                  onClick={() => setDummyOpen(true)}
                >
                  {dummyBusy ? "Mengisi data contoh…" : "Isi Data Dummy"}
                </Button>
                {dummyProgress ? (
                  <p className="mt-2 text-[11px] font-medium text-emerald-700">{dummyProgress}</p>
                ) : null}
                {dummyHasil ? (
                  <div className="mt-2">
                    <Alert tone="success">{dummyHasil}</Alert>
                  </div>
                ) : null}
              </div>
            </div>
          </Card>

          <div className="sticky bottom-3 flex flex-wrap items-center justify-end gap-2 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-sm">
            <span className="mr-auto text-[11px] text-slate-500">
              {jadwalDirty ? "Ada perubahan belum disimpan." : "Jadwal sesuai konfigurasi tersimpan."}
            </span>
            <Button
              variant="secondary"
              disabled={!jadwalDirty || saving}
              onClick={() => {
                setJadwal(jadwalBase);
                setAktif(aktifBase);
              }}
            >
              Batal
            </Button>
            <Button onClick={simpanJadwal} disabled={!canManage || !jadwalDirty || saving}>
              {saving ? "Menyimpan…" : "Simpan Perubahan"}
            </Button>
          </div>
        </div>
      ) : tab === "lokasi" ? (
        <div className="space-y-4">
          <Alert tone="info">
            Validasi geofence untuk <strong>Presensi Masuk, Izin Keluar, Kembali ke Kantor, dan
            Presensi Pulang</strong> dijalankan di server. Mode WFO mewajibkan titik berada dalam
            radius; mode WFH dapat dilakukan dari luar area kantor.
          </Alert>

          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <Card>
              <div className="mb-2 flex items-center gap-2">
                <p className="text-sm font-bold text-slate-900">Peta Lokasi &amp; Radius Geofence</p>
                <Badge tone="indigo">Akses Admin</Badge>
              </div>
              <p className="mb-3 text-[11px] text-slate-500">
                Geser marker atau klik peta untuk memindahkan titik kantor. Lingkaran biru putus-putus
                mengikuti nilai radius.
              </p>
              {lokasi ? (
                <MapPicker
                  latitude={Number(lokasi.latitude)}
                  longitude={Number(lokasi.longitude)}
                  radius={Number(lokasi.radius_meter)}
                  onChange={(lat, lng) => {
                    if (!canManage) return;
                    setLokasi({
                      ...lokasi,
                      latitude: Number(lat.toFixed(7)),
                      longitude: Number(lng.toFixed(7)),
                    });
                  }}
                />
              ) : (
                <EmptyState
                  title="Lokasi belum dikonfigurasi"
                  description="Isi data lokasi kantor pada formulir di samping."
                />
              )}
            </Card>

            <Card>
              <div className="space-y-3">
                <Field label="Nama Lokasi" required>
                  <TextInput
                    value={lokasi?.nama_lokasi ?? ""}
                    disabled={!canManage}
                    onChange={(e) => lokasi && setLokasi({ ...lokasi, nama_lokasi: e.target.value })}
                    placeholder="Kantor BAPPERIDA Kabupaten Bogor"
                  />
                </Field>
                <Field label="Alamat">
                  <TextInput
                    value={lokasi?.alamat ?? ""}
                    disabled={!canManage}
                    onChange={(e) => lokasi && setLokasi({ ...lokasi, alamat: e.target.value })}
                    placeholder="Komplek Perkantoran Pemda Cibinong"
                  />
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Latitude" required>
                    <TextInput
                      type="number"
                      step="0.0000001"
                      value={lokasi?.latitude ?? ""}
                      disabled={!canManage}
                      onChange={(e) => lokasi && setLokasi({ ...lokasi, latitude: Number(e.target.value) })}
                    />
                  </Field>
                  <Field label="Longitude" required>
                    <TextInput
                      type="number"
                      step="0.0000001"
                      value={lokasi?.longitude ?? ""}
                      disabled={!canManage}
                      onChange={(e) => lokasi && setLokasi({ ...lokasi, longitude: Number(e.target.value) })}
                    />
                  </Field>
                </div>
                <Field label="Radius Geofence (meter)" required hint="Rekomendasi 100–250 meter.">
                  <TextInput
                    type="number"
                    value={lokasi?.radius_meter ?? ""}
                    disabled={!canManage}
                    onChange={(e) => lokasi && setLokasi({ ...lokasi, radius_meter: Number(e.target.value) })}
                  />
                </Field>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={lokasi?.is_active ?? true}
                    disabled={!canManage}
                    onChange={(e) => lokasi && setLokasi({ ...lokasi, is_active: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                  />
                  Status Lokasi Aktif
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" icon="pin" onClick={() => gunakanLokasiSaatIni("form")}>
                    Gunakan Lokasi Saat Ini
                  </Button>
                </div>
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                  <Button
                    variant="secondary"
                    disabled={!lokasiDirty || saving}
                    onClick={() => setLokasi(lokasiBase)}
                  >
                    Batal
                  </Button>
                  <Button onClick={simpanLokasi} disabled={!canManage || !lokasiDirty || saving}>
                    {saving ? "Menyimpan…" : "Simpan Perubahan"}
                  </Button>
                </div>
              </div>
            </Card>
          </div>

          <Card>
            <div className="flex items-center gap-2">
              <p className="text-sm font-bold text-slate-900">Uji Geofence</p>
              <Badge tone="indigo">Akses Admin</Badge>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Masukkan koordinat atau gunakan lokasi perangkat untuk menguji apakah titik berada dalam
              radius kantor.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <Field label="Latitude uji">
                <TextInput value={ujiLat} onChange={(e) => setUjiLat(e.target.value)} placeholder="-6.4861" />
              </Field>
              <Field label="Longitude uji">
                <TextInput value={ujiLng} onChange={(e) => setUjiLng(e.target.value)} placeholder="106.8534" />
              </Field>
              <div className="flex items-end gap-2">
                <Button onClick={() => ujiGeofence()} icon="search">
                  Uji Geofence
                </Button>
                <Button variant="secondary" onClick={() => gunakanLokasiSaatIni("uji")} icon="pin">
                  Lokasi Saya
                </Button>
              </div>
            </div>
            {ujiError ? (
              <div className="mt-3">
                <Alert tone="danger">{ujiError}</Alert>
              </div>
            ) : null}
            {ujiResult ? (
              <div
                className={cn(
                  "mt-3 flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3",
                  ujiResult.dalamRadius
                    ? "border-emerald-200 bg-emerald-50"
                    : "border-rose-200 bg-rose-50",
                )}
              >
                <Badge tone={ujiResult.dalamRadius ? "green" : "red"} dot>
                  {ujiResult.dalamRadius ? "Dalam Radius" : "Luar Radius"}
                </Badge>
                <span className="text-xs text-slate-700">
                  Jarak <strong>{ujiResult.jarak} m</strong> dari {ujiResult.namaLokasi} (radius{" "}
                  {ujiResult.radius} m).
                </span>
              </div>
            ) : (
              <p className="mt-3 text-[11px] text-slate-400">
                Hasil pengujian akan menampilkan “Dalam Radius” atau “Luar Radius” beserta jarak meter.
              </p>
            )}
          </Card>
        </div>
      ) : (
        <div className="space-y-4">
          <Alert tone="info">
            Pengaturan berlaku untuk <strong>pengajuan baru setelah disimpan</strong>. Pengajuan lama
            dan riwayat tidak berubah. Metode OTOMATIS membuat pengajuan langsung berstatus
            DISETUJUI dengan penyetuju “SISTEM (Otomatis)” dan tetap tampil di Pengajuan Izin.
          </Alert>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <p className="text-sm font-bold text-slate-900">Metode Persetujuan per Jenis Izin</p>
                <Badge tone="indigo">Akses Admin</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="soft"
                  size="sm"
                  disabled={!canManage}
                  onClick={() =>
                    setApprovalEdits(
                      Object.fromEntries(
                        approval.map((a) => [a.jenis, "OTOMATIS" as const]),
                      ) as Record<string, Approval["metode"]>,
                    )
                  }
                >
                  Otomatis Semua
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!canManage}
                  onClick={() =>
                    setApprovalEdits(
                      Object.fromEntries(
                        approval.map((a) => [a.jenis, "PERLU_PERSETUJUAN" as const]),
                      ) as Record<string, Approval["metode"]>,
                    )
                  }
                >
                  Perlu Persetujuan Semua
                </Button>
              </div>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead>
                  <tr className="border-y border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                    <th className="px-3 py-2.5 font-semibold">No</th>
                    <th className="px-3 py-2.5 font-semibold">Jenis Pengajuan</th>
                    <th className="px-3 py-2.5 font-semibold">Metode Persetujuan</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {approval.length ? (
                    approval.map((a, idx) => {
                      const metode = approvalEdits[a.jenis] ?? a.metode;
                      const rowDirty = metode !== a.metode;
                      return (
                        <tr key={a.jenis} className="border-b border-slate-100 last:border-0">
                          <td className="px-3 py-2.5 text-xs tabular-nums text-slate-500">{idx + 1}</td>
                          <td className="px-3 py-2.5">
                            <p className="text-xs font-semibold text-slate-800">
                              {JENIS_IZIN.find((j) => j.kode === a.jenis)?.label ?? a.jenis}
                            </p>
                            <p className="font-mono text-[9px] uppercase text-slate-400">{a.jenis}</p>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap gap-2">
                              {[
                                { key: "PERLU_PERSETUJUAN", label: "Perlu Persetujuan" },
                                { key: "OTOMATIS", label: "Otomatis" },
                              ].map((opt) => (
                                <label
                                  key={opt.key}
                                  className={cn(
                                    "flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium",
                                    metode === opt.key
                                      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                      : "border-slate-200 bg-white text-slate-600",
                                    !canManage && "cursor-not-allowed opacity-70",
                                  )}
                                >
                                  <input
                                    type="radio"
                                    name={`metode-${a.jenis}`}
                                    checked={metode === opt.key}
                                    disabled={!canManage}
                                    onChange={() =>
                                      setApprovalEdits((prev) => ({ ...prev, [a.jenis]: opt.key as Approval["metode"] }))
                                    }
                                    className="h-3 w-3 text-emerald-600"
                                  />
                                  {opt.label}
                                </label>
                              ))}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-[10px] text-slate-600">
                            <p className="font-semibold text-slate-700">
                              Pengajuan Baru: {metode === "OTOMATIS" ? "Disetujui" : "Menunggu Persetujuan"}
                            </p>
                            <p className="mt-0.5">
                              Diatur Admin: {a.diubah_by_name ?? "-"}, {waktuLengkap(a.updated_at)}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={!rowDirty}
                                onClick={() =>
                                  setApprovalEdits((prev) => ({ ...prev, [a.jenis]: a.metode }))
                                }
                                className={cn(buttonClass({ size: "sm", variant: "ghost" }), "px-2")}
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                disabled={!canManage || !rowDirty || saving}
                                onClick={() => simpanApproval([a.jenis])}
                                className={cn(buttonClass({ size: "sm", variant: "soft" }), "px-2")}
                              >
                                Simpan
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5}>
                        <EmptyState title="Belum ada pengaturan approval" description="Muat ulang halaman untuk mengambil data." />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <span className="mr-auto text-[11px] text-slate-500">
                {approvalDirty
                  ? "Ada perubahan metode approval yang belum disimpan."
                  : "Semua pengaturan sudah sesuai konfigurasi tersimpan."}
              </span>
              <Button
                variant="secondary"
                disabled={!approvalDirty}
                onClick={() =>
                  setApprovalEdits(
                    Object.fromEntries(approval.map((a) => [a.jenis, a.metode])) as Record<
                      string,
                      Approval["metode"]
                    >,
                  )
                }
              >
                Batal
              </Button>
              <Button onClick={() => simpanApproval()} disabled={!canManage || !approvalDirty || saving}>
                {saving ? "Menyimpan…" : "Simpan Perubahan"}
              </Button>
            </div>
          </Card>
        </div>
      )}

      <Modal
        open={!!pendingTab}
        onClose={() => setPendingTab(null)}
        title="Perubahan belum disimpan"
        subtitle="Pindah tab akan membuang perubahan pada tab ini."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingTab(null)}>
              Tetap di sini
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (tab === "jadwal") {
                  setJadwal(jadwalBase);
                  setAktif(aktifBase);
                }
                if (tab === "lokasi") setLokasi(lokasiBase);
                if (tab === "approval") {
                  setApprovalEdits(
                    Object.fromEntries(approval.map((a) => [a.jenis, a.metode])) as Record<
                      string,
                      Approval["metode"]
                    >,
                  );
                }
                if (pendingTab) setTab(pendingTab);
                setPendingTab(null);
              }}
            >
              Buang &amp; pindah
            </Button>
          </>
        }
      >
        <p className="text-xs text-slate-600">
          Anda memiliki perubahan yang belum disimpan. Simpan terlebih dahulu agar konfigurasi tidak
          hilang.
        </p>
      </Modal>

      <Modal
        open={dummyOpen}
        onClose={() => setDummyOpen(false)}
        title="Isi data contoh (dummy)"
        subtitle="Presensi, izin, keterlambatan, dan jurnal contoh untuk semua peserta."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDummyOpen(false)}>
              Batal
            </Button>
            <Button onClick={isiDataDummy}>Ya, isi data contoh</Button>
          </>
        }
      >
        <p className="text-xs text-slate-600">
          Periode: {BULAN[0]}–{BULAN[Number(wibDate().slice(5, 7)) - 1]} {wibDate().slice(0, 4)}.
          Data yang sudah ada tidak ditimpa. Proses bisa memakan waktu beberapa menit dan sebaiknya
          jangan menutup halaman sampai selesai.
        </p>
      </Modal>

      <PresensiManualModal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        onSaved={() => showToast("Presensi manual tersimpan.")}
      />

      {toast ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </div>
  );
}
