export const KETERLAMBATAN_DITERIMA = "DITERIMA_DENGAN_ALASAN";

/**
 * Keterlambatan yang sudah diproses dan diterima dengan alasan dianggap Hadir,
 * sehingga tidak lagi dihitung sebagai Terlambat pada presensi, laporan, dan portal.
 * Jam check-in asli tetap disimpan apa adanya.
 */
export function terlambatEfektif(
  isLate: boolean,
  statusProses: string | null | undefined,
): boolean {
  return isLate && statusProses !== KETERLAMBATAN_DITERIMA;
}
