import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isiDataDummy } from "@/lib/dummy-data";
import { HttpError, num, ok, withApi } from "@/lib/http";

export const maxDuration = 120;

export async function POST(request: Request) {
  return withApi(async () => {
    await requirePermission(request, "pkl.presensi.settings_manage");
    const body = await request.json().catch(() => ({}));
    const bulan = Math.round(num(body.bulan, NaN));
    const tahun = Math.round(num(body.tahun, NaN));
    if (!Number.isFinite(bulan) || bulan < 1 || bulan > 12) {
      throw new HttpError(400, "Bulan tidak valid.");
    }
    if (!Number.isFinite(tahun) || tahun < 2020 || tahun > 2100) {
      throw new HttpError(400, "Tahun tidak valid.");
    }
    const db = await getDb();
    const hasil = await isiDataDummy(db, bulan, tahun);
    return ok(hasil);
  });
}
