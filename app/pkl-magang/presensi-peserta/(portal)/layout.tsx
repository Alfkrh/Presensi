"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { Modal, Button, cn } from "@/components/ui";
import { useSession } from "@/lib/session";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const BASE = "/pkl-magang/presensi-peserta";

const TABS = [
  { href: BASE, label: "Presensi", icon: "check" },
  { href: `${BASE}/jurnal`, label: "Jurnal", icon: "book" },
  { href: `${BASE}/riwayat`, label: "Riwayat", icon: "history" },
  { href: `${BASE}/profil`, label: "Profil", icon: "user" },
];

export default function PortalLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useSession("peserta");
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installVisible, setInstallVisible] = useState(false);
  const [installHelp, setInstallHelp] = useState(false);
  const [standalone, setStandalone] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
      setInstallVisible(true);
    };
    const onInstalled = () => setInstallVisible(false);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setStandalone(isStandalone);
    if (!isStandalone) setInstallVisible(true);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    if (installEvent) {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      if (choice.outcome === "accepted") setInstallVisible(false);
      setInstallEvent(null);
    } else {
      setInstallHelp(true);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-600" />
          Memuat portal…
        </div>
      </div>
    );
  }
  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950">
      <div className="relative mx-auto flex min-h-screen w-full max-w-[430px] flex-col bg-slate-50 pb-28 dark:bg-slate-950">
        {children}
      </div>

      {installVisible && !standalone ? (
        <button
          type="button"
          onClick={install}
          className="fixed bottom-[86px] left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-emerald-900/20 active:scale-95"
        >
          <Icon name="install" size={15} className="mr-1.5 inline" />
          Install Aplikasi
        </button>
      ) : null}

      <nav className="fixed bottom-0 left-1/2 z-40 w-full max-w-[430px] -translate-x-1/2 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="grid grid-cols-4">
          {TABS.map((t) => {
            const active = t.href === BASE ? pathname === t.href : pathname.startsWith(t.href);
            return (
              <Link
                key={t.href}
                href={t.href}
                className={cn(
                  "flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold transition-colors",
                  active
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-slate-400 dark:text-slate-500",
                )}
              >
                <span
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-xl",
                    active && "bg-emerald-50 dark:bg-emerald-950",
                  )}
                >
                  <Icon name={t.icon} size={18} />
                </span>
                {t.label}
              </Link>
            );
          })}
        </div>
      </nav>

      <Modal
        open={installHelp}
        onClose={() => setInstallHelp(false)}
        title="Install Aplikasi"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setInstallVisible(false)}>
              Nanti saja
            </Button>
            <Button onClick={() => setInstallHelp(false)}>Mengerti</Button>
          </>
        }
      >
        <div className="space-y-2 text-xs text-slate-600">
          <p>Pasang portal ini ke layar utama perangkat Anda:</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Buka menu browser (titik tiga / tombol bagikan).</li>
            <li>Pilih <strong>Tambahkan ke layar utama</strong> atau <strong>Install app</strong>.</li>
            <li>Konfirmasi, lalu buka dari ikon di layar utama.</li>
          </ol>
          <p className="text-[10px] text-slate-400">
            Prompt install otomatis muncul pada Chrome/Edge ketika aplikasi memenuhi syarat PWA.
          </p>
        </div>
      </Modal>
    </div>
  );
}
