"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiGet } from "./client";
import type { Permission, Role } from "./permissions";

export type SessionUser = {
  id: string;
  username: string;
  nama: string;
  role: Role;
  pesertaId: string | null;
  permissions: Permission[];
};

export function useSession(checkRole?: "admin" | "peserta") {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    apiGet<{ user: SessionUser }>("/api/auth/me")
      .then((data) => {
        if (!alive) return;
        setUser(data.user);
        setLoading(false);
        if (checkRole === "admin" && data.user.role === "peserta") {
          router.replace("/pkl-magang/presensi-peserta");
        }
        if (checkRole === "peserta" && data.user.role !== "peserta") {
          // Sesi yang aktif bukan peserta (mis. admin): tampilkan halaman masuk peserta
          // alih-alih melempar pengguna ke dashboard.
          router.replace("/pkl-magang/presensi-peserta/masuk");
        }
      })
      .catch(() => {
        if (!alive) return;
        setLoading(false);
        const next = typeof window !== "undefined" ? window.location.pathname : "";
        if (next.startsWith("/pkl-magang/presensi-peserta")) {
          router.replace("/pkl-magang/presensi-peserta/masuk");
        } else {
          router.replace(`/masuk${next ? `?next=${encodeURIComponent(next)}` : ""}`);
        }
      });
    return () => {
      alive = false;
    };
  }, [router, checkRole]);

  return { user, loading };
}

export function hasPermission(user: SessionUser | null, permission: Permission): boolean {
  return !!user?.permissions.includes(permission);
}
