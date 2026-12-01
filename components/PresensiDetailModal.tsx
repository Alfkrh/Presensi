"use client";

import { useCallback, useEffect, useState } from "react";
import { apiGet, apiSend } from "@/lib/client";
import { Avatar, Icon } from "./icons";
import { MiniMap } from "./Map";
import {
  Alert,
  Badge,
  Button,
  Field,
  Modal,
  Spinner,
  TextArea,
  cn,
} from "./ui";

type Detail = {
  peserta: {
    id: string;
    nama: string;
    nomorId: string;
    jenis: string;
    sekolah: string;
    jurusan: string | null;
    bidang: string;
    status: string;
  };
  tanggalLabel: string;
  presensi: null | {
    id: string;
    source: string;
    isManual: boolean;
    manualAlasan: string | null;
    manualBy: string | null;
    isLate: boolean;
    menitTerlambat: number;
    verifikasiStatus: string;
    verifiedCatatan: string | null;
    verifiedBy: string | null;
    checkIn: null | {
      jam: string;
      lat: number | null;
      lng: number | null;
      jarak: number | null;
      akurasi: number | null;
      dalamRadius: boolean | null;
      foto: string | null;
    };
    leaveOut: null | { jam: string; catatan: string | null };
    kembali: null | { jam: string };
    checkOut: null | {
      jam: string;
      lat: number | null;
      lng: number | null;
      jarak: number | null;
      akurasi: number | null;
      dalamRadius: boolean | null;
      foto: string | null;
    };
  };
  izin: Array<{ jenis: string; status: string; alasan: string }>;
  log: Array<{
    tipe: string;
    label: string;
    jam: string;
    oleh: string | null;
    catatan: string | null;
  }>;
};

const VERIFIKASI_BADGE: Record<string, { tone: "green" | "amber" | "red"; label: string }> = {
  VERIFIED: { tone: "green", label: "Terverifikasi" },
  PENDING: { tone: "amber", label: "Menunggu Verifikasi" },
  INVALID: { tone: "red", label: "Tidak Valid" },
};

export function PresensiDetailModal({
  open,
  onClose,
  pesertaId,
  tanggal,
  canVerify,
  canCancel,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  pesertaId: string | null;
  tanggal: string;
  canVerify: boolean;
  canCancel: boolean;
  onChanged?: () => void;
}) {
  const [data, setData] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [catatan, setCatatan] = useState("");
  const [batalAlasan, setBatalAlasan] = useState("");
  const [showBatal, setShowBatal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [office, setOffice] = useState<{ lat: number; lng: number; radius: number } | null>(null);

  const load = useCallback(async () => {
    if (!pesertaId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet<Detail>(
        `/api/presensi/${pesertaId}?tanggal=${encodeURIComponent(tanggal)}`,
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat detail presensi.");
    } finally {
      setLoading(false);
    }
  }, [pesertaId, tanggal]);

  useEffect(() => {
    if (!open) {
      setData(null);
      setCatatan("");
      setBatalAlasan("");
      setShowBatal(false);
      return;
    }
    load();
    apiGet<{ lokasi: { latitude: number; longitude: number; radius_meter: number } | null }>(
      "/api/settings/lokasi",
    )
      .then((res) =>
        res.lokasi
          ? {
              lat: res.lokasi.latitude,
              lng: res.lokasi.longitude,
              radius: res.lokasi.radius_meter,
            }
          : null,
      )
      .then(setOffice)
      .catch(() => setOffice(null));
  }, [open, load]);

  const verifikasi = async (status: "VERIFIED" | "INVALID") => {
    if (!data?.presensi) return;
    setSaving(true);
    setError(null);
    try {
      await apiSend("/api/presensi/aksi/verifikasi", "POST", {
        presensiId: data.presensi.id,
        status,
        catatan,
      });
      setCatatan("");
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memverifikasi presensi.");
    } finally {
      setSaving(false);
    }
  };

  const batalkan = async () => {
    if (!data?.presensi) return;
    setSaving(true);
    setError(null);
    try {
      await apiSend("/api/presensi/aksi/batal", "POST", {
        presensiId: data.presensi.id,
        alasan: batalAlasan,
      });
      setShowBatal(false);
      setBatalAlasan("");
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membatalkan presensi.");
    } finally {
      setSaving(false);
    }
  };

  const p = data?.presensi;
  const statusBadge = VERIFIKASI_BADGE[p?.verifikasiStatus ?? "PENDING"];
  const fotoIn = p?.checkIn?.foto;
  const fotoOut = p?.checkOut?.foto;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={data ? `Rincian Presensi — ${data.peserta.nama}` : "Rincian Presensi"}
      subtitle={data ? `${data.tanggalLabel} · ${data.peserta.nomorId}` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          {p && canCancel ? (
            <Button variant="danger" icon="trash" onClick={() => setShowBatal((v) => !v)}>
              Batalkan Presensi
            </Button>
          ) : null}
          {p && canVerify ? (
            p.verifikasiStatus === "INVALID" ? (
              <Button
                variant="secondary"
                disabled={saving}
                onClick={() => verifikasi("VERIFIED")}
              >
                Tandai Valid
              </Button>
            ) : (
              <Button
                variant="secondary"
                disabled={saving}
                onClick={() => verifikasi("INVALID")}
                className="border-rose-300 text-rose-700 hover:bg-rose-50"
              >
                Tandai Tidak Valid
              </Button>
            )
          ) : null}
        </>
      }
    >
      {loading ? (
        <Spinner label="Memuat detail presensi…" />
      ) : error && !data ? (
        <Alert tone="danger">{error}</Alert>
      ) : data ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="flex items-center gap-3">
              <Avatar name={data.peserta.nama} size={42} />
              <div>
                <p className="text-sm font-bold text-slate-900">{data.peserta.nama}</p>
                <p className="text-[11px] text-slate-500">
                  {data.peserta.jenis} · {data.peserta.bidang}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {p ? (
                <>
                  <Badge tone={statusBadge.tone}>{statusBadge.label}</Badge>
                  <Badge tone={p.source === "MANUAL" ? "slate" : "blue"}>
                    {p.source === "MANUAL" ? "Presensi Manual" : "Aplikasi"}
                  </Badge>
                  {p.isLate ? (
                    <Badge tone="amber">Terlambat {p.menitTerlambat} menit</Badge>
                  ) : (
                    <Badge tone="green">Tepat Waktu</Badge>
                  )}
                </>
              ) : (
                <Badge tone="slate">Tidak ada presensi</Badge>
              )}
            </div>
          </div>

          {data.izin.length ? (
            <Alert tone="info" title="Izin disetujui pada tanggal ini">
              {data.izin.map((i) => i.jenis).join(", ")} — {data.izin[0].alasan}
            </Alert>
          ) : null}

          {!p ? (
            <div className="rounded-xl border border-dashed border-slate-300 px-6 py-10 text-center">
              <p className="text-sm font-semibold text-slate-700">Tidak ada presensi</p>
              <p className="mt-1 text-xs text-slate-500">
                Peserta tidak memiliki catatan presensi pada tanggal ini.
              </p>
            </div>
          ) : (
            <>
              <div className="grid gap-3 md:grid-cols-2">
                {[
                  {
                    label: "Foto Check-in",
                    foto: fotoIn,
                    jam: p.checkIn?.jam,
                    empty: p.isManual
                      ? "Presensi manual — tidak ada foto kamera."
                      : "Foto check-in tidak tersedia.",
                  },
                  {
                    label: "Foto Check-out",
                    foto: fotoOut,
                    jam: p.checkOut?.jam,
                    empty: p.checkOut
                      ? "Foto check-out tidak tersedia."
                      : "Belum melakukan presensi pulang.",
                  },
                ].map((box) => (
                  <div key={box.label} className="rounded-xl border border-slate-200 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-700">{box.label}</p>
                      {box.jam ? <Badge tone="slate">{box.jam} WIB</Badge> : null}
                    </div>
                    {box.foto ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={box.foto}
                        alt={box.label}
                        className="h-64 w-full rounded-lg bg-slate-900 object-contain ring-1 ring-slate-200"
                      />
                    ) : (
                      <div className="flex h-44 flex-col items-center justify-center rounded-lg bg-slate-50 text-center text-[11px] text-slate-500 ring-1 ring-slate-200">
                        <Icon name="camera" size={22} className="mb-1 text-slate-400" />
                        {box.empty}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid gap-3 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="mb-2 text-xs font-semibold text-slate-700">Validasi GPS</p>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    {[
                      ["Koordinat Check-in", p.checkIn ? `${p.checkIn.lat ?? "-"}, ${p.checkIn.lng ?? "-"}` : "-"],
                      ["Akurasi GPS", p.checkIn?.akurasi ? `± ${p.checkIn.akurasi} m` : "-"],
                      ["Jarak ke kantor", p.checkIn?.jarak != null ? `${p.checkIn.jarak} m` : "-"],
                      [
                        "Status radius",
                        p.checkIn?.dalamRadius == null
                          ? "-"
                          : p.checkIn.dalamRadius
                            ? "Dalam Radius"
                            : "Luar Radius",
                      ],
                      ["Koordinat Check-out", p.checkOut ? `${p.checkOut.lat ?? "-"}, ${p.checkOut.lng ?? "-"}` : "-"],
                      ["Jarak pulang", p.checkOut?.jarak != null ? `${p.checkOut.jarak} m` : "-"],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-lg bg-slate-50 px-2.5 py-2">
                        <p className="text-[10px] text-slate-500">{label}</p>
                        <p className="mt-0.5 font-mono text-[11px] font-semibold text-slate-800">
                          {value}
                        </p>
                      </div>
                    ))}
                  </div>
                  {p.checkIn?.lat != null && p.checkIn?.lng != null ? (
                    <div className="mt-2">
                      <MiniMap
                        latitude={p.checkIn.lat}
                        longitude={p.checkIn.lng}
                        radius={office?.radius ?? 150}
                        office={office ? { lat: office.lat, lng: office.lng } : null}
                      />
                      <p className="mt-1 text-[10px] text-slate-400">
                        Merah: titik check-in · Hijau: kantor · Lingkaran: radius geofence.
                      </p>
                    </div>
                  ) : null}
                </div>

                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="mb-2 text-xs font-semibold text-slate-700">Log Kronologis</p>
                  <ol className="space-y-3">
                    {data.log.length ? (
                      data.log.map((l, i) => (
                        <li key={`${l.tipe}-${i}`} className="flex gap-2.5">
                          <span
                            className={cn(
                              "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                              l.tipe === "AUDIT"
                                ? "bg-amber-50 text-amber-700"
                                : "bg-emerald-50 text-emerald-700",
                            )}
                          >
                            <Icon
                              name={
                                l.tipe === "CHECK_IN"
                                  ? "check"
                                  : l.tipe === "LEAVE_OUT"
                                    ? "external"
                                    : l.tipe === "RETURN"
                                      ? "home"
                                      : l.tipe === "CHECK_OUT"
                                        ? "logout"
                                        : "edit"
                              }
                              size={13}
                            />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-slate-800">
                              {l.label}
                              <span className="ml-1.5 font-mono font-normal text-slate-500">
                                {l.jam} WIB
                              </span>
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {l.oleh ? `oleh ${l.oleh}` : "—"}
                              {l.catatan ? ` · ${l.catatan}` : ""}
                            </p>
                          </div>
                        </li>
                      ))
                    ) : (
                      <li className="text-[11px] text-slate-500">Belum ada log.</li>
                    )}
                  </ol>
                  {p.isManual ? (
                    <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[10px] text-slate-600">
                      <p className="font-semibold">Presensi manual</p>
                      <p>Alasan: {p.manualAlasan ?? "-"}</p>
                      <p>Operator: {p.manualBy ?? "-"}</p>
                    </div>
                  ) : null}
                  {p.verifikasiStatus !== "PENDING" ? (
                    <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-[10px] text-slate-600">
                      <p className="font-semibold">Verifikasi oleh {p.verifiedBy ?? "Sistem"}</p>
                      <p>Catatan: {p.verifiedCatatan ?? "-"}</p>
                    </div>
                  ) : null}
                </div>
              </div>

              {canVerify ? (
                <div className="rounded-xl border border-slate-200 p-3">
                  <Field label="Catatan verifikasi (opsional)" hint="Boleh dikosongkan.">
                    <TextArea
                      value={catatan}
                      onChange={(e) => setCatatan(e.target.value)}
                      placeholder="Contoh: Foto sesuai, koordinat dalam radius kantor."
                    />
                  </Field>
                </div>
              ) : null}

              {showBatal && canCancel ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
                  <p className="text-xs font-semibold text-rose-800">Batalkan presensi</p>
                  <p className="mt-0.5 text-[11px] text-rose-700">
                    Presensi akan dihapus, status kehadiran menjadi tidak hadir, dan tindakan
                    tercatat pada audit log.
                  </p>
                  <div className="mt-2">
                    <TextArea
                      value={batalAlasan}
                      onChange={(e) => setBatalAlasan(e.target.value)}
                      placeholder="Alasan pembatalan (wajib)"
                    />
                  </div>
                  <div className="mt-2 flex justify-end gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setShowBatal(false)}>
                      Kembali
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={saving}
                      onClick={batalkan}
                    >
                      {saving ? "Memproses…" : "Batalkan Presensi"}
                    </Button>
                  </div>
                </div>
              ) : null}

              {error ? <Alert tone="danger">{error}</Alert> : null}
            </>
          )}
        </div>
      ) : null}
    </Modal>
  );
}
