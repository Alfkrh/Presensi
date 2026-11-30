import Link from "next/link";
import { Icon } from "@/components/icons";

const DEMO = [
  { role: "Admin PKL & Magang", user: "admin.pkl", pass: "Admin#2026" },
  { role: "Superadmin G-Apps", user: "superadmin", pass: "Gapps#2026" },
  { role: "Pembimbing Lapangan", user: "pembimbing", pass: "Bimbing#2026" },
  { role: "Operator Kepegawaian", user: "operator", pass: "Operator#2026" },
  { role: "Peserta PKL", user: "PKL-2026-001", pass: "Peserta#2026" },
  { role: "Peserta Magang", user: "MGG-2026-004", pass: "Peserta#2026" },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col justify-center px-6 py-12">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500 text-white">
            <Icon name="building" size={24} />
          </span>
          <div>
            <p className="text-sm font-semibold text-emerald-300">G-Apps Bapperida</p>
            <h1 className="text-2xl font-bold tracking-tight">Presensi PKL &amp; Magang</h1>
          </div>
        </div>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300">
          Modul Administrasi Presensi &amp; Pengaturan Presensi PKL/Magang — BAPPERIDA Kabupaten
          Bogor. Seluruh perhitungan waktu memakai WIB (Asia/Jakarta, UTC+07:00) dan diproses di
          server.
        </p>

        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <Link
            href="/pkl-magang/presensi-dashboard"
            className="group rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-emerald-400/50 hover:bg-white/10"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <Icon name="dashboard" size={20} />
            </span>
            <h2 className="mt-4 text-lg font-semibold">Dashboard Admin</h2>
            <p className="mt-1 text-sm text-slate-300">
              Dashboard presensi, data &amp; verifikasi, izin, jurnal, laporan, keterlambatan, dan
              pengaturan jadwal/lokasi/approval.
            </p>
            <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-300">
              Masuk dashboard admin <Icon name="arrowRight" size={16} />
            </span>
          </Link>

          <Link
            href="/pkl-magang/presensi-peserta/masuk"
            className="group rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-emerald-400/50 hover:bg-white/10"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <Icon name="camera" size={20} />
            </span>
            <h2 className="mt-4 text-lg font-semibold">Portal Presensi Peserta</h2>
            <p className="mt-1 text-sm text-slate-300">
              PWA mobile-first: presensi masuk/pulang dengan foto kamera, GPS geofence, izin, jurnal
              harian, dan riwayat aktivitas.
            </p>
            <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-300">
              Masuk portal peserta <Icon name="arrowRight" size={16} />
            </span>
          </Link>
        </div>

        <div className="mt-8 rounded-2xl border border-white/10 bg-white/5 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Akun demo (seed)
          </p>
          <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
            {DEMO.map((d) => (
              <div key={d.user} className="rounded-lg border border-white/10 bg-slate-900/60 px-3 py-2">
                <p className="font-semibold text-slate-200">{d.role}</p>
                <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                  {d.user} / {d.pass}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-slate-400">
            Kata sandi hanya untuk data seed pengembangan. Ganti <code>JWT_SECRET</code> dan akun
            sebelum dipakai di lingkungan produksi.
          </p>
        </div>
      </div>
    </main>
  );
}
