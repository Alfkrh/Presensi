"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { buttonClass, cn, Field, TextInput } from "@/components/ui";
import { apiGet, apiSend, useServerClock } from "@/lib/client";

export default function MasukPesertaPage() {
  const router = useRouter();
  const clock = useServerClock();
  const [nomorId, setNomorId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sesiLain, setSesiLain] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    apiGet<{ user: { nama: string; role: string } }>("/api/auth/me")
      .then((data) => {
        if (!alive) return;
        if (data.user.role === "peserta") {
          router.replace("/pkl-magang/presensi-peserta");
        } else {
          setSesiLain(data.user.nama);
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiSend<{ user: { role: string } }>("/api/auth/login", "POST", {
        username: nomorId.trim(),
        password,
      });
      if (res.user.role !== "peserta") {
        setError(
          "Akun ini bukan akun peserta. Admin dan pembimbing masuk melalui halaman masuk dashboard admin.",
        );
        setLoading(false);
        return;
      }
      router.replace("/pkl-magang/presensi-peserta");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal masuk.");
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-100">
      <div className="mx-auto flex min-h-screen w-full max-w-[430px] flex-col bg-slate-50">
        <header className="rounded-b-3xl bg-gradient-to-b from-emerald-700 to-emerald-600 px-5 pb-12 pt-6 text-white shadow-sm">
          <div className="flex items-center justify-between">
            <Link href="/" className="text-[11px] font-semibold text-emerald-100 hover:text-white">
              ← Beranda
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-semibold">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
              Server {clock.jamWib} WIB
            </span>
          </div>
          <span className="mt-6 flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
            <Icon name="camera" size={22} />
          </span>
          <p className="mt-3 text-[10px] font-semibold uppercase tracking-wider text-emerald-100">
            G-Apps Bapperida
          </p>
          <h1 className="mt-0.5 text-2xl font-bold">Masuk Portal Peserta</h1>
          <p className="mt-1 text-[11px] text-emerald-100">
            Presensi, izin, jurnal harian, dan riwayat PKL/Magang.
          </p>
        </header>

        <div className="-mt-8 space-y-3 px-4 pb-8">
          <form
            onSubmit={submit}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <Field
              label="Nomor ID Peserta"
              required
              hint="Masuk memakai Nomor ID Magang/PKL, contoh PKL-2026-001 atau MGG-2026-004."
            >
              <TextInput
                value={nomorId}
                onChange={(e) => setNomorId(e.target.value)}
                autoComplete="username"
                placeholder="PKL-2026-001"
                required
              />
            </Field>
            <Field label="Kata sandi" required>
              <TextInput
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </Field>
            {error ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
                {error}
              </div>
            ) : null}
            <button
              type="submit"
              disabled={loading}
              className={cn(buttonClass({ size: "lg" }), "w-full")}
            >
              {loading ? "Memproses…" : "Masuk"}
              {!loading ? <Icon name="arrowRight" size={16} /> : null}
            </button>
          </form>

          {sesiLain ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] text-amber-800">
              <Icon name="info" size={13} className="mr-1 inline" />
              Masih ada sesi admin aktif ({sesiLain}). Masuk dengan Nomor ID peserta akan mengganti sesi
              tersebut.
            </div>
          ) : null}

          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[11px] text-slate-600">
            <Icon name="dashboard" size={13} className="mr-1 inline" />
            Admin atau pembimbing?{" "}
            <Link href="/masuk" className="font-semibold text-emerald-700 underline">
              Masuk dashboard admin
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
