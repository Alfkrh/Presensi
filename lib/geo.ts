import { getDb } from "./db";
import { dayOfWeek } from "./time";

export type JadwalRow = {
  id: string;
  hari: number;
  mode_kerja: "WFO" | "WFH" | "NONAKTIF";
  jam_masuk: string;
  jam_pulang: string;
  toleransi_menit: number;
  is_active: boolean;
};

export type LokasiRow = {
  id: string;
  nama_lokasi: string;
  alamat: string | null;
  latitude: number;
  longitude: number;
  radius_meter: number;
  is_active: boolean;
};

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371000;
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export async function getLokasiAktif(): Promise<LokasiRow | null> {
  const db = await getDb();
  const rows = await db.query<LokasiRow>(
    `SELECT id, nama_lokasi, alamat, latitude::float8 AS latitude, longitude::float8 AS longitude,
            radius_meter, is_active
     FROM pkl_presensi_lokasi ORDER BY is_active DESC, updated_at DESC LIMIT 1`,
  );
  return rows[0] ?? null;
}

export async function getJadwal(): Promise<JadwalRow[]> {
  const db = await getDb();
  return db.query<JadwalRow>(
    `SELECT id, hari, mode_kerja, jam_masuk::text AS jam_masuk, jam_pulang::text AS jam_pulang,
            toleransi_menit, is_active
     FROM pkl_presensi_jadwal ORDER BY hari`,
  );
}

export type HariEfektif = {
  tanggal: string;
  hari: number;
  namaHari: string;
  libur: boolean;
  jenisLibur: "WEEKEND" | "NASIONAL" | "CUTI_BERSAMA" | null;
  namaLibur: string | null;
  modeKerja: "WFO" | "WFH" | "NONAKTIF";
  jamMasuk: string;
  jamPulang: string;
  toleransi: number;
};

export async function getHariEfektif(tanggal: string): Promise<HariEfektif> {
  const db = await getDb();
  const hari = dayOfWeek(tanggal);
  const jadwalRows = await db.query<JadwalRow>(
    `SELECT id, hari, mode_kerja, jam_masuk::text AS jam_masuk, jam_pulang::text AS jam_pulang,
            toleransi_menit, is_active
     FROM pkl_presensi_jadwal WHERE hari = $1`,
    [hari],
  );
  const liburRows = await db.query<{ nama: string; jenis: string }>(
    "SELECT nama, jenis FROM sistem_hari_libur WHERE tanggal = $1",
    [tanggal],
  );

  const jadwal = jadwalRows[0];
  const libur = liburRows[0];
  const weekend = hari === 0 || hari === 6;
  const mode = jadwal?.mode_kerja ?? (weekend ? "NONAKTIF" : "WFO");

  return {
    tanggal,
    hari,
    namaHari: ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"][hari],
    libur: weekend || !!libur || mode === "NONAKTIF",
    jenisLibur: libur ? (libur.jenis as "NASIONAL" | "CUTI_BERSAMA") : weekend ? "WEEKEND" : null,
    namaLibur: libur?.nama ?? null,
    modeKerja: mode,
    jamMasuk: jadwal?.jam_masuk?.slice(0, 5) ?? "07:30",
    jamPulang: jadwal?.jam_pulang?.slice(0, 5) ?? "16:00",
    toleransi: jadwal?.toleransi_menit ?? 0,
  };
}

export function hitungJarak(
  lokasi: LokasiRow | null,
  lat: number,
  lng: number,
): { jarak: number; dalamRadius: boolean } {
  if (!lokasi) return { jarak: 0, dalamRadius: true };
  const jarak = haversineMeters(lat, lng, Number(lokasi.latitude), Number(lokasi.longitude));
  return { jarak, dalamRadius: jarak <= Number(lokasi.radius_meter) };
}
