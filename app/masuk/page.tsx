"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { buttonClass, cn, Field, TextInput } from "@/components/ui";
import { apiSend, useServerClock } from "@/lib/client";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const clock = useServerClock();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiSend<{ user: { role: string } }>("/api/auth/login", "POST", {
        username,
        password,
      });
      if (res.user.role === "peserta") {
        setError(
          "Akun peserta tidak dapat masuk di halaman admin. Gunakan halaman masuk Portal Presensi Peserta.",
        );
        setLoading(false);
        return;
      }
      const next = params.get("next");
      router.replace(next && next.startsWith("/pkl-magang") ? next : "/pkl-magang/presensi-dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal masuk.");
      setLoading(false);
    }
  };

  return (
    <main className="grid min-h-screen bg-slate-50 lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-emerald-900 p-10 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-emerald-700/40" />
        <div className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-emerald-800/60" />
        <div className="relative">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10">
              <Icon name="building" size={22} />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-200">
                G-Apps Bapperida
              </p>
              <p className="text-sm font-semibold">Pemerintah Kabupaten Bogor</p>
            </div>
          </div>
          <h1 className="mt-12 max-w-md text-3xl font-bold leading-tight">
            Administrasi Presensi &amp; Pengaturan Presensi PKL/Magang
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-emerald-100">
            Kelola kehadiran peserta magang dan siswa PKL: verifikasi foto &amp; GPS, pengajuan izin,
            jurnal harian, laporan siap cetak, hingga pengaturan jadwal, geofence, dan approval.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-emerald-50">
            {[
              "Semua waktu dihitung server dalam WIB (UTC+07:00)",
              "RBAC: Superadmin, Admin PKL, Pembimbing, Operator",
              "Ekspor Excel, CSV, dan cetak A4 landscape",
            ].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/15">
                  <Icon name="check" size={12} />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-[11px] text-emerald-200">
          Badan Perencanaan Pembangunan, Riset dan Inovasi Daerah — Kabupaten Bogor
        </p>
      </section>

      <section className="flex flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-6 flex items-center justify-between">
            <Link href="/" className="text-xs font-semibold text-slate-500 hover:text-emerald-700">
              ← Beranda
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Server {clock.jamWib} WIB
            </span>
          </div>

          <p className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white">
            <Icon name="dashboard" size={12} /> Admin &amp; Pembimbing
          </p>
          <h2 className="mt-2 text-2xl font-bold text-slate-900">Masuk Dashboard Admin</h2>
          <p className="mt-1 text-sm text-slate-500">
            Khusus Superadmin, Admin PKL &amp; Magang, Pembimbing Lapangan, dan Operator.
          </p>

          <form onSubmit={submit} className="mt-5 space-y-4">
            <Field label="Nama pengguna" required>
              <TextInput
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                placeholder="admin.pkl"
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
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            ) : null}
            <button type="submit" disabled={loading} className={cn(buttonClass({ size: "lg" }), "w-full")}>
              {loading ? "Memproses…" : "Masuk"}
              {!loading ? <Icon name="arrowRight" size={16} /> : null}
            </button>
          </form>

          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[11px] text-emerald-800">
            <Icon name="users" size={13} className="mr-1 inline" />
            Peserta PKL/Magang?{" "}
            <Link
              href="/pkl-magang/presensi-peserta/masuk"
              className="font-semibold underline hover:text-emerald-900"
            >
              Masuk di Portal Presensi Peserta
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

export default function MasukPage() {
  return (
    <Suspense fallback={<div className="p-10 text-sm text-slate-500">Memuat halaman masuk…</div>}>
      <LoginForm />
    </Suspense>
  );
}
