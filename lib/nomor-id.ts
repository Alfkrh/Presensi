import type { Db } from "./db";
import { wibDate } from "./time";

/** Prefix Nomor ID peserta: PKL untuk PKL, MGG untuk Magang. */
export function prefixNomorId(jenis: string): "PKL" | "MGG" {
  return jenis.toUpperCase() === "MAGANG" ? "MGG" : "PKL";
}

/**
 * Nomor ID berikutnya dengan format PREFIX-TAHUN-URUT (contoh PKL-2026-023).
 * Urutan dihitung per prefix dan per tahun, mengikuti data yang sudah ada.
 */
export function nomorIdBerikutnya(
  jenis: string,
  terpakai: string[],
  tahun: string = wibDate().slice(0, 4),
): string {
  const prefix = prefixNomorId(jenis);
  const pola = new RegExp(`^${prefix}-${tahun}-(\\d+)$`, "i");
  let terbesar = 0;
  for (const nomor of terpakai) {
    const cocok = pola.exec(nomor.trim());
    if (!cocok) continue;
    terbesar = Math.max(terbesar, Number(cocok[1]));
  }
  return `${prefix}-${tahun}-${String(terbesar + 1).padStart(3, "0")}`;
}

/** Baca Nomor ID yang sudah terpakai lalu hasilkan nomor berikutnya. */
export async function buatNomorId(db: Db, jenis: string): Promise<string> {
  const rows = await db.query<{ nomor_id: string }>("SELECT nomor_id FROM pkl_peserta");
  return nomorIdBerikutnya(
    jenis,
    rows.map((r) => r.nomor_id),
  );
}
