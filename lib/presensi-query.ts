import { getDb } from "./db";
import { getJadwal, type JadwalRow } from "./geo";
import { datesBetween, dayOfWeek } from "./time";

export type WorkdayInfo = {
  dates: string[];
  workdays: string[];
  jadwalMap: Map<number, JadwalRow>;
  liburSet: Set<string>;
};

export async function loadWorkdays(dari: string, sampai: string): Promise<WorkdayInfo> {
  const db = await getDb();
  const [jadwal, liburRows] = await Promise.all([
    getJadwal(),
    db.query<{ t: string }>(
      `SELECT to_char(tanggal, 'YYYY-MM-DD') AS t FROM sistem_hari_libur
       WHERE tanggal BETWEEN $1 AND $2`,
      [dari, sampai],
    ),
  ]);
  const jadwalMap = new Map(jadwal.map((j) => [j.hari, j]));
  const liburSet = new Set(liburRows.map((r) => r.t));
  const dates = datesBetween(dari, sampai);
  const workdays = dates.filter((d) => {
    const j = jadwalMap.get(dayOfWeek(d));
    return (j?.mode_kerja ?? "NONAKTIF") !== "NONAKTIF" && !liburSet.has(d);
  });
  return { dates, workdays, jadwalMap, liburSet };
}

/** Irisan hari kerja dengan rentang tanggal tertentu. */
export function workdaysBetween(
  info: WorkdayInfo,
  dari: string,
  sampai: string,
): string[] {
  return info.workdays.filter((d) => d >= dari && d <= sampai);
}
