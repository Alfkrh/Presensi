"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ADMIN_MENU, ROLE_LABEL, type Permission } from "@/lib/permissions";
import { apiSend, useServerClock } from "@/lib/client";
import { hasPermission, useSession } from "@/lib/session";
import { Avatar, Icon } from "./icons";
import { buttonClass, cn } from "./ui";

const MENU_PERMISSION: Record<string, Permission> = {
  "/pkl-magang/presensi-dashboard": "pkl.presensi.view",
  "/pkl-magang/presensi-dashboard/data": "pkl.presensi.view",
  "/pkl-magang/presensi-dashboard/izin": "pkl.presensi.izin.view",
  "/pkl-magang/presensi-dashboard/jurnal-harian": "pkl.presensi.jurnal.view",
  "/pkl-magang/presensi-dashboard/laporan": "pkl.presensi.laporan.view",
  "/pkl-magang/presensi-dashboard/keterlambatan": "pkl.presensi.keterlambatan.view",
  "/pkl-magang/settings/presensi": "pkl.presensi.settings_view",
};

export function AdminShell({ children }: { children: ReactNode }) {
  const { user, loading } = useSession("admin");
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const clock = useServerClock();

  const logout = async () => {
    await apiSend("/api/auth/logout", "POST").catch(() => undefined);
    router.replace("/masuk");
  };

  const isActive = (href: string) =>
    href === "/pkl-magang/presensi-dashboard" ? pathname === href : pathname.startsWith(href);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-600" />
          Memeriksa sesi…
        </div>
      </div>
    );
  }
  if (!user) return null;

  const menu = ADMIN_MENU.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      const perm = MENU_PERMISSION[item.href];
      return !perm || hasPermission(user, perm);
    }),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="min-h-screen bg-slate-50">
      {open ? (
        <button
          type="button"
          aria-label="Tutup menu"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
        />
      ) : null}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <Icon name="building" size={20} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900">G-Apps Bapperida</p>
            <p className="truncate text-[11px] text-slate-500">Presensi PKL &amp; Magang</p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="ml-auto rounded-md p-1 text-slate-400 lg:hidden"
            aria-label="Tutup sidebar"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {menu.map((group) => (
            <div key={group.label} className="mb-5">
              <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {group.label}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      isActive(item.href)
                        ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-100"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                    )}
                  >
                    <Icon
                      name={item.icon}
                      size={17}
                      className={isActive(item.href) ? "text-emerald-600" : "text-slate-400"}
                    />
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-100 p-3">
          <Link href="/pkl-magang/presensi-peserta" className="mb-2 flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-slate-500 hover:bg-slate-50">
            <Icon name="external" size={14} /> Buka Portal Peserta
          </Link>
          <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5">
            <Avatar name={user.nama} size={34} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-800">{user.nama}</p>
              <p className="truncate text-[10px] text-slate-500">{ROLE_LABEL[user.role]}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Keluar"
              aria-label="Keluar"
              className="rounded-md p-1.5 text-slate-400 hover:bg-white hover:text-rose-600"
            >
              <Icon name="logout" size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur print:hidden">
          <div className="flex items-center gap-3 px-4 py-3 lg:px-8">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 lg:hidden"
              aria-label="Buka menu"
            >
              <Icon name="filter" size={16} />
            </button>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Sistem Pemerintahan Digital
              </p>
              <p className="truncate text-xs font-semibold text-slate-700">
                Administrasi Presensi &amp; Pengaturan Presensi
              </p>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <span className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 sm:inline-flex">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                Server
                <span className="tabular-nums">{clock.jamWib} WIB</span>
              </span>
              <span className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3">
                <Avatar name={user.nama} size={26} />
                <span className="max-w-[120px] truncate text-[11px] font-semibold text-slate-700">
                  {user.username}
                </span>
              </span>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 lg:px-8">
          <div className="mb-4 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 print:hidden">
            <Link href="/pkl-magang/presensi-dashboard" className="hover:text-emerald-700">
              Beranda
            </Link>
            <Icon name="chevronRight" size={12} />
            <span className="font-medium text-slate-600">PKL &amp; Magang</span>
            <Icon name="chevronRight" size={12} />
            <span className="font-medium text-slate-600">Presensi</span>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

export function ReadOnlySettingsNotice({ canManage }: { canManage: boolean }) {
  if (canManage) return null;
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
      <p className="font-semibold">Mode baca saja</p>
      <p className="mt-0.5">
        Peran Anda dapat melihat pengaturan, tetapi perubahan hanya dapat dilakukan Admin PKL
        (permission <code className="font-mono">pkl.presensi.settings_manage</code>).
      </p>
      <button type="button" disabled className={cn(buttonClass({ size: "sm", variant: "secondary" }), "mt-2")}>
        Simpan Perubahan
      </button>
    </div>
  );
}
