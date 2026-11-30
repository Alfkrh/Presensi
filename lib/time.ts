export const TZ = "Asia/Jakarta";

const dateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const timeFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
export const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export function wibDate(d: Date = new Date()): string {
  return dateFmt.format(d);
}

export function wibTime(d: Date = new Date()): string {
  return timeFmt.format(d);
}

/** Menit sejak 00:00 WIB */
export function wibMinutes(d: Date = new Date()): number {
  return timeToMinutes(wibTime(d));
}

export function timeToMinutes(t: string | null | undefined): number {
  if (!t) return 0;
  const [h, m] = t.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

export function minutesToTime(total: number): string {
  const t = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/** Date object dari tanggal + jam WIB */
export function wibDateTime(dateStr: string, time: string): Date {
  return new Date(`${dateStr}T${time.length === 5 ? time : time.slice(0, 5)}:00+07:00`);
}

function utcNoon(dateStr: string): Date {
  return new Date(`${dateStr}T12:00:00Z`);
}

export function addDays(dateStr: string, days: number): string {
  const d = utcNoon(dateStr);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function dayOfWeek(dateStr: string): number {
  return utcNoon(dateStr).getUTCDay();
}

export function isWeekend(dateStr: string): boolean {
  const d = dayOfWeek(dateStr);
  return d === 0 || d === 6;
}

export function formatTanggal(dateStr: string, withDay = false): string {
  const d = utcNoon(dateStr);
  const tgl = d.getUTCDate();
  const bln = BULAN[d.getUTCMonth()];
  const thn = d.getUTCFullYear();
  if (!withDay) return `${tgl} ${bln} ${thn}`;
  return `${HARI[d.getUTCDay()]}, ${tgl} ${bln} ${thn}`;
}

export function formatTanggalSingkat(dateStr: string): string {
  const d = utcNoon(dateStr);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function formatJam(iso: string | Date | null | undefined): string {
  if (!iso) return "-";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "-";
  return wibTime(d);
}

export function formatWaktuLengkap(iso: string | Date | null | undefined): string {
  if (!iso) return "-";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "-";
  return `${formatTanggal(wibDate(d))} ${wibTime(d)} WIB`;
}

/** Senin sebagai awal minggu */
export function weekStart(dateStr: string): string {
  const dow = dayOfWeek(dateStr);
  const offset = dow === 0 ? -6 : 1 - dow;
  return addDays(dateStr, offset);
}

export function weekDates(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function monthRange(bulan: number, tahun: number): { dari: string; sampai: string } {
  const last = new Date(Date.UTC(tahun, bulan, 0)).getUTCDate();
  return {
    dari: `${tahun}-${String(bulan).padStart(2, "0")}-01`,
    sampai: `${tahun}-${String(bulan).padStart(2, "0")}-${String(last).padStart(2, "0")}`,
  };
}

export function datesBetween(dari: string, sampai: string): string[] {
  const out: string[] = [];
  let cur = dari;
  let guard = 0;
  while (cur <= sampai && guard < 400) {
    out.push(cur);
    cur = addDays(cur, 1);
    guard++;
  }
  return out;
}

export function hariIniWib(): string {
  return wibDate();
}

export function daysInclusive(dari: string, sampai: string): number {
  const a = utcNoon(dari).getTime();
  const b = utcNoon(sampai).getTime();
  return Math.max(1, Math.round((b - a) / 86400000) + 1);
}
