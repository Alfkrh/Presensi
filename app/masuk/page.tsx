"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { buttonClass, cn, Field, TextInput } from "@/components/ui";
import { apiSend, useServerClock } from "@/lib/client";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const clock = useServerClock();
  const [tab, setTab] = useState<"admin" | "peserta">("admin");
  const [username, setUsername] = useState("admin.pkl");
  const [password, setPassword] = useState("Admin#2026");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const accounts = DEMO_ACCOUNTS.filter((a) =>
    tab === "peserta" ? a.role === "peserta" : a.role !== "peserta",
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiSend<{ user: { role: string } }>("/api/auth/login", "POST", {
        username,
        password,
      });
      const next = params.get("next");
      if (res.user.role === "peserta") router.replace("/portal");
      else router.replace(next && next.startsWith("/pkl-magang") ? next : "/pkl-magang/presensi-dashboard");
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
              "Portal peserta PWA dengan kamera dan GPS",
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
          <h2 className="text-2xl font-bold text-slate-900">Masuk ke G-Apps</h2>
          <p className="mt-1 text-sm text-slate-500">
            Gunakan akun G-Apps Bapperida Anda untuk melanjutkan.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            {[
              { key: "admin", label: "Admin & Pendamping" },
              { key: "peserta", label: "Peserta" },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setTab(t.key as "admin" | "peserta");
                  const acc = t.key === "peserta" ? DEMO_ACCOUNTS[4] : DEMO_ACCOUNTS[0];
                  setUsername(acc.username);
                  setPassword(acc.password);
                  setError(null);
                }}
                className={cn(
                  "rounded-lg py-2 text-xs font-semibold transition",
                  tab === t.key ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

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

          <div className="mt-6">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Akun demo
            </p>
            <div className="mt-2 space-y-1.5">
              {accounts.map((a) => (
                <button
                  key={a.username}
                  type="button"
                  onClick={() => {
                    setUsername(a.username);
                    setPassword(a.password);
                    setError(null);
                  }}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-left hover:border-emerald-300 hover:bg-emerald-50/50"
                >
                  <span>
                    <span className="block text-xs font-semibold text-slate-700">{a.label}</span>
                    <span className="block text-[10px] text-slate-500">{a.description}</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">{a.username}</span>
                </button>
              ))}
            </div>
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
