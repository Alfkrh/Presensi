import { timeToMinutes } from "./time";

export type IzinWaktu = {
  tanggal: string;
  tanggal_selesai: string;
  waktu_mulai?: string | null;
  waktu_selesai?: string | null;
};

export type RentangIzin = {
  /** Menit awal izin pada hari tersebut; 0 berarti sejak awal hari. */
  mulai: number;
  /** Menit akhir izin pada hari tersebut; 1440 berarti sampai akhir hari. */
  selesai: number;
  /** Tanpa jam mulai/selesai → izin berlaku sepanjang hari. */
  sepanjangHari: boolean;
  /** Contoh: "12:00–16:00". */
  labelWaktu: string | null;
};

/**
 * Jam izin hanya berlaku pada hari pertama (mulai) dan hari terakhir (selesai);
 * hari-hari di antaranya dianggap izin sepanjang hari.
 */
export function rentangIzinHari(izin: IzinWaktu, hari: string): RentangIzin {
  const mulaiJam = izin.waktu_mulai?.slice(0, 5) ?? "";
  const selesaiJam = izin.waktu_selesai?.slice(0, 5) ?? "";
  const mulai = izin.tanggal === hari && mulaiJam ? timeToMinutes(mulaiJam) : 0;
  const selesai =
    izin.tanggal_selesai === hari && selesaiJam ? timeToMinutes(selesaiJam) : 24 * 60;
  return {
    mulai,
    selesai,
    sepanjangHari: mulai <= 0 && selesai >= 24 * 60,
    labelWaktu: mulaiJam || selesaiJam ? `${mulaiJam || "00:00"}–${selesaiJam || "23:59"}` : null,
  };
}

/** Izin menutup presensi masuk bila masih berjalan pada jendela kedatangan (jam masuk + toleransi). */
export function izinMenutupMasuk(
  rentang: RentangIzin,
  jamMasuk: string,
  toleransiMenit: number,
): boolean {
  const batas = timeToMinutes(jamMasuk) + Math.max(0, toleransiMenit);
  return rentang.mulai <= batas && rentang.selesai > batas;
}

/** Izin yang berakhir pada/melewati jam pulang membuat presensi pulang tidak diwajibkan. */
export function izinSampaiPulang(rentang: RentangIzin, jamPulang: string): boolean {
  return rentang.selesai >= timeToMinutes(jamPulang);
}
