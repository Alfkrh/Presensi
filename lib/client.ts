"use client";

import { useEffect, useState } from "react";
import { wibDate } from "./time";

export async function apiGet<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error ?? "Gagal memuat data.");
  return body as T;
}

export async function apiSend<T>(
  url: string,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  payload?: unknown,
): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: payload ? { "Content-Type": "application/json" } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error ?? "Permintaan gagal diproses.");
  return body as T;
}

export function formatWibClock(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

/** Jam mengikuti server (offset dihitung dari /api/health). */
export function useServerClock() {
  const [offset, setOffset] = useState<number | null>(null);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    let alive = true;
    const sync = async () => {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        const data = (await res.json()) as { serverNow: string };
        if (alive) setOffset(new Date(data.serverNow).getTime() - Date.now());
      } catch {
        /* abaikan, tetap pakai jam lokal */
      }
    };
    sync();
    const syncTimer = setInterval(sync, 60_000);
    const tick = setInterval(() => setNow(new Date()), 1000);
    return () => {
      alive = false;
      clearInterval(syncTimer);
      clearInterval(tick);
    };
  }, []);

  const serverNow = now === null ? null : offset === null ? now : new Date(now.getTime() + offset);
  return {
    serverNow,
    jamWib: serverNow ? formatWibClock(serverNow) : "--:--",
    label: serverNow ? `${formatWibClock(serverNow)} WIB` : "—",
  };
}

/** Tanggal hari ini (WIB) yang baru tersedia setelah komponen ter-mount di klien. */
export function useClientToday() {
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    setToday(wibDate());
  }, []);
  return today;
}

export function useToast() {
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  return {
    toast,
    showToast: (message: string, tone: "success" | "error" = "success") =>
      setToast({ message, tone }),
  };
}

export function copyToClipboard(text: string) {
  return navigator.clipboard?.writeText(text) ?? Promise.reject(new Error("Clipboard tidak tersedia"));
}
