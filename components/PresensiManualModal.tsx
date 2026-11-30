"use client";

import { useEffect, useState } from "react";
import { apiGet, apiSend, formatWibClock } from "@/lib/client";
import { wibDate } from "@/lib/time";
import { formatTanggal } from "@/lib/time";
import { Icon } from "./icons";
import {
  Alert,
  Badge,
  Button,
  cn,
  Field,
  Modal,
  Select,
  Spinner,
  TextArea,
  TextInput,
} from "./ui";

type PesertaOption = {
  id: string;
  nama: string;
  nomor_id: string;
  bidang: string;
  status: string;
};

type Kandidat = { id: string; tanggal: string; jam_masuk: string };

export function PresensiManualModal({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const [jenis, setJenis] = useState<"MASUK" | "PULANG">("MASUK");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PesertaOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [peserta, setPeserta] = useState<PesertaOption | null>(null);
  const [tanggal, setTanggal] = useState("");
  const [jam, setJam] = useState("");
  const [today, setToday] = useState("");
  const [alasan, setAlasan] = useState("");
  const [kandidat, setKandidat] = useState<Kandidat[]>([]);
  const [loadingKandidat, setLoadingKandidat] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setJenis("MASUK");
    setQuery("");
    setResults([]);
    setPeserta(null);
    const tgl = wibDate();
    setToday(tgl);
    setTanggal(tgl);
    setJam(formatWibClock(new Date()));
    setAlasan("");
    setKandidat([]);
    setError(null);
  }, [open]);

  useEffect(() => {
    if (!open || peserta || query.trim().length < 2) {
      setResults([]);
      return;
    }
    let alive = true;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await apiGet<{ data: PesertaOption[] }>(
          `/api/peserta?status=AKTIF&q=${encodeURIComponent(query.trim())}`,
        );
        if (alive) setResults(res.data);
      } catch {
        if (alive) setResults([]);
      } finally {
        if (alive) setSearching(false);
      }
    }, 280);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [open, query, peserta]);

  useEffect(() => {
    if (jenis !== "PULANG" || !peserta) {
      setKandidat([]);
      return;
    }
    let alive = true;
    setLoadingKandidat(true);
    apiGet<{ data: Kandidat[] }>(`/api/presensi/manual?pesertaId=${peserta.id}`)
      .then((res) => {
        if (!alive) return;
        setKandidat(res.data);
        if (res.data[0]) {
          setTanggal(res.data[0].tanggal);
          setJam(formatWibClock(new Date()));
        }
      })
      .catch(() => undefined)
      .finally(() => alive && setLoadingKandidat(false));
    return () => {
      alive = false;
    };
  }, [jenis, peserta]);

  const submit = async () => {
    setError(null);
    if (!peserta) return setError("Pilih peserta terlebih dahulu.");
    if (!alasan.trim()) return setError("Alasan manual wajib diisi.");
    setSaving(true);
    try {
      await apiSend("/api/presensi/manual", "POST", {
        jenis,
        pesertaId: peserta.id,
        tanggal,
        jam,
        alasan: alasan.trim(),
      });
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan presensi manual.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Presensi Manual"
      subtitle="Pencatatan darurat oleh operator — tanpa foto & GPS"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button onClick={submit} disabled={saving} icon="check">
            {saving ? "Menyimpan…" : "Simpan Presensi Manual"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          {(["MASUK", "PULANG"] as const).map((j) => (
            <button
              key={j}
              type="button"
              onClick={() => {
                setJenis(j);
                setError(null);
                setTanggal(today);
              }}
              className={cn(
                "rounded-lg py-2 text-xs font-semibold transition",
                jenis === j ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500",
              )}
            >
              {j === "MASUK" ? "Presensi Masuk" : "Presensi Pulang"}
            </button>
          ))}
        </div>

        <div className="relative">
          <Field label="Peserta" required hint="Ketik minimal 2 huruf nama atau nomor ID peserta.">
            {peserta ? (
              <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-emerald-900">{peserta.nama}</p>
                  <p className="font-mono text-[11px] text-emerald-700">{peserta.nomor_id}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPeserta(null);
                    setQuery("");
                  }}
                  className="rounded-md p-1 text-emerald-700 hover:bg-emerald-100"
                  aria-label="Ganti peserta"
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                    <Icon name="search" size={15} />
                  </span>
                  <TextInput
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Cari nama peserta atau ID PKL/Magang…"
                    className="pl-9"
                  />
                </div>
                {query.length >= 2 ? (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                    {searching ? (
                      <Spinner label="Mencari peserta…" />
                    ) : results.length ? (
                      results.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            setPeserta(r);
                            setQuery("");
                            setResults([]);
                          }}
                          className="flex w-full items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-left hover:bg-emerald-50"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-semibold text-slate-800">
                              {r.nama}
                            </span>
                            <span className="block truncate text-[10px] text-slate-500">
                              {r.bidang}
                            </span>
                          </span>
                          <Badge tone="slate">{r.nomor_id}</Badge>
                        </button>
                      ))
                    ) : (
                      <p className="px-3 py-4 text-center text-xs text-slate-500">
                        Peserta tidak ditemukan.
                      </p>
                    )}
                  </div>
                ) : null}
              </>
            )}
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {jenis === "MASUK" ? (
            <Field label="Tanggal presensi" required>
              <TextInput
                type="date"
                value={tanggal}
                max={today || undefined}
                onChange={(e) => setTanggal(e.target.value)}
              />
            </Field>
          ) : (
            <Field
              label="Tanggal presensi masuk"
              required
              hint="Hanya tanggal dengan presensi masuk dan belum ada presensi pulang."
            >
              {loadingKandidat ? (
                <Spinner label="Memuat tanggal…" />
              ) : kandidat.length ? (
                <Select
                  value={tanggal}
                  onChange={(e) => {
                    setTanggal(e.target.value);
                    setJam(formatWibClock(new Date()));
                  }}
                >
                  {kandidat.map((k) => (
                    <option key={k.id} value={k.tanggal}>
                      {formatTanggal(k.tanggal)} — masuk {k.jam_masuk}
                    </option>
                  ))}
                </Select>
              ) : (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                  Tidak ada presensi masuk tanpa presensi pulang untuk peserta ini.
                </div>
              )}
            </Field>
          )}
          <Field label="Jam manual (WIB)" required>
            <TextInput type="time" value={jam} onChange={(e) => setJam(e.target.value)} />
          </Field>
        </div>

        <Alert tone="info">
          Data tersimpan dengan <strong>source = MANUAL</strong> dan tidak memiliki foto maupun GPS.
          Jam presensi asli milik peserta tidak diubah.
        </Alert>

        <Field label="Alasan manual" required hint="Tercatat pada audit log dan riwayat peserta.">
          <TextArea
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            placeholder="Contoh: Ponsel peserta rusak, tidak dapat melakukan presensi melalui portal."
          />
        </Field>

        {error ? <Alert tone="danger">{error}</Alert> : null}
      </div>
    </Modal>
  );
}
